// Builds the assistant's reply to a chat message: acknowledge what was understood, then ask
// for the next missing piece with suggested answers. Deterministic; no model involved.
import { POPULAR_IDS, STATION_BY_ID, defaultStationForCity } from '../data/stations';
import { dateText, discountKnown, type FactChange, type Facts } from './conversation';
import { addDays, formatShort, toIso, today } from './dates';
import { formatKm } from './geo';
import { formatDuration, transfersLabel, type Offer } from './offers';
import { bookingLinks, type BookingLink } from './booking';
import { DEFAULT_PLATFORM, cardsOf, platformName, type PlatformId } from './platforms';
import { formatMinutes } from './presentation';
import { discountsSummary, travellersSummary } from './travellers';
import type { Trip } from './trip';
import type { TimeRole } from './types';

export type ChipAction =
  /** Sends the text as a user message; it runs through the same recognition as typed text. */
  | { type: 'send'; text: string }
  /** Puts a prompt word ("von ") into the composer so completion takes over. */
  | { type: 'prompt'; text: string }
  /**
   * Free choice ("Andere Zeit", "Anderer Bahnhof"): opens the same searchable picker as a tag,
   * anchored at the chip. The chosen value is sent as a short message.
   */
  | { type: 'pick'; slot: 'start' | 'ziel' | 'date' | 'time'; role?: TimeRole }
  | { type: 'locate' }
  /** Repeats failed timetable requests. */
  | { type: 'retry' }
  /** Opens the travellers dialog (count, age groups, discounts). */
  | { type: 'travellers' }
  /** Shows the next earlier or later connections in this reply's list (no new message). */
  | { type: 'more'; dir: 'earlier' | 'later' }
  | { type: 'reset' };

export interface Chip {
  key: string;
  label: string;
  meta?: string;
  icon?: 'check' | 'pin' | 'train' | 'clock' | 'calendar' | 'plus' | 'locate' | 'route' | 'users';
  primary?: boolean;
  action: ChipAction;
}

export type MessagePart = string | { strong: string };

export type Topic = 'welcome' | 'ziel' | 'start' | 'date' | 'time' | 'travellers' | 'discount' | 'class' | 'ready';

export interface Reply {
  topic: Topic;
  paragraphs: MessagePart[][];
  chips: Chip[];
  /** Waiting for the location; the reply is rebuilt once it is known. */
  pending?: boolean;
  offers?: {
    list: Offer[];
    bestId: string;
    /** The platform the "Buchen" button preselects; `links` holds the link of every platform per offer. */
    platform: PlatformId;
    links: Record<string, Record<PlatformId, BookingLink>>;
    /** Identifies the answer itself, without connections added by "Frühere / Spätere". */
    key: string;
    /** Shown full width above and below the list; missing at the start or end of the day. */
    earlier?: Chip;
    later?: Chip;
    /** Connections for this direction are being fetched. */
    loading?: 'earlier' | 'later';
  };
}

export type LocationStatus = 'idle' | 'locating' | 'gps' | 'simulated';

/**
 * No connection for the trip: names what narrowed the search and offers the likely ways out.
 * Observation (2026-12-19): München Marienplatz → Köln Hbf "ohne Umstieg" has no result, while
 * München Hbf → Köln Hbf has direct ICE; Marienplatz is a suburban stop.
 */
function noConnection(trip: Trip, facts: Facts) {
  const noTransfers = facts.options.transfers?.kind === 'transfers' && facts.options.transfers.max === 0;
  const start = trip.start?.station;
  const hbf = start && start.type !== 'hbf' ? defaultStationForCity(start.city) : undefined;
  const fixes: Chip[] = [
    ...(noTransfers ? [send('any-transfers', 'Auch mit Umstieg', 'auch mit Umstieg', { icon: 'plus', primary: true })] : []),
    ...(hbf && hbf.type === 'hbf' && hbf.id !== start!.id && hbf.id !== trip.ziel?.id
      ? [send('start-hbf', `Von ${hbf.name}`, `von ${hbf.name}`, { icon: 'pin', primary: !noTransfers })]
      : []),
  ];
  return {
    fixes,
    /** " ohne Umstieg" for the sentence "… keine passende Verbindung ohne Umstieg". */
    constraint: noTransfers ? ' ohne Umstieg' : '',
    /** "mehr" only fits today: later in the day nothing runs anymore, on another day nothing is missing. */
    paragraph: (day: string, today: boolean): MessagePart[] => [
      `${day} finde ich${trip.start ? ` ab ${trip.start.station.name}` : ''}${noTransfers ? ' ohne Umstieg' : ''} keine passende Verbindung${today ? ' mehr' : ''}.`,
    ],
  };
}

/** Why a platform was preselected by the route. */
const routeNote = (platform: PlatformId) => (platform === 'oebb' ? 'Fahrt innerhalb Österreichs' : 'Fahrt innerhalb der Schweiz');

/** What the discount question names per platform. */
const CARD_QUESTION: Record<PlatformId, string> = {
  db: 'eine BahnCard',
  sbb: 'ein Halbtax oder GA',
  oebb: 'eine Vorteilscard',
};

const send = (key: string, label: string, text = label, extra: Partial<Chip> = {}): Chip => ({
  key,
  label,
  action: { type: 'send', text },
  ...extra,
});

/** Minutes per "Frühere / Spätere Verbindungen" step. */
export const MORE_STEP = 120;

const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1);

function popularDestinations(excludeId?: string): Chip[] {
  return POPULAR_IDS.filter((id) => id !== excludeId)
    .slice(0, 4)
    .map((id) => {
      const s = STATION_BY_ID.get(id)!;
      return send(id, s.city, `nach ${s.name}`, { icon: 'train' });
    });
}

/** The question for the next missing piece, in fixed order: destination → start → time → result. */
export function nextQuestion(trip: Trip, facts: Facts, location: LocationStatus): Reply {
  if (!trip.ziel) {
    return {
      topic: 'ziel',
      paragraphs: [['Wohin soll es gehen?']],
      chips: [...popularDestinations(facts.start), { key: 'other', label: 'Anderes Ziel', icon: 'plus', action: { type: 'pick', slot: 'ziel' } }],
    };
  }

  if (!facts.start) {
    if (location === 'locating' || location === 'idle') {
      return {
        topic: 'start',
        pending: true,
        paragraphs: [['Ich suche den nächsten Bahnhof zu deinem Standort …']],
        chips: [{ key: 'own', label: 'Start selbst angeben', icon: 'plus', action: { type: 'pick', slot: 'start' } }],
      };
    }
    if (trip.start) {
      const simulated = trip.start.source === 'simulated';
      const [first, ...rest] = trip.nearby;
      return {
        topic: 'start',
        paragraphs: [
          [
            'Startest du in ',
            { strong: first.station.name },
            '? ',
            simulated
              ? first.km === 0
                ? 'Dein Standort ist nicht verfügbar, deshalb schlage ich den Hauptbahnhof vor.'
                : `Das ist der nächste Bahnhof zu deinem simulierten Standort (${formatKm(first.km)}), weil kein GPS verfügbar ist.`
              : `Das ist der nächste Bahnhof zu deinem Standort (${formatKm(first.km)} entfernt).`,
          ],
        ],
        chips: [
          send('yes', `Ja, ab ${first.station.name}`, `Ja, von ${first.station.name}`, { icon: 'check', primary: true }),
          ...rest.map((n) => send(n.station.id, n.station.name, `von ${n.station.name}`, { icon: 'pin', meta: formatKm(n.km) })),
          { key: 'other', label: 'Anderer Bahnhof', icon: 'plus', action: { type: 'pick', slot: 'start' } },
          ...(simulated ? [{ key: 'locate', label: 'Standort erneut abfragen', icon: 'locate', action: { type: 'locate' } } as Chip] : []),
        ],
      };
    }
  }

  // Every essential is asked for, nothing is silently assumed: first the day …
  if (!facts.date) {
    const day = (n: number) => toIso(addDays(today(), n));
    const saturday = (() => {
      const d = today();
      return toIso(addDays(d, ((6 - d.getDay() + 7) % 7) || 7));
    })();
    const extra = [day(3), saturday].filter((iso, i, all) => all.indexOf(iso) === i && iso > day(2));
    return {
      topic: 'date',
      paragraphs: [['An welchem Tag möchtest du fahren?']],
      chips: [
        send('today', 'Heute', 'heute', { icon: 'calendar', primary: true }),
        send('tomorrow', 'Morgen', 'morgen', { icon: 'calendar' }),
        send('dayafter', 'Übermorgen', 'übermorgen', { icon: 'calendar' }),
        ...extra.map((iso) => send(iso, formatShort(iso), `am ${formatShort(iso).split(', ')[1]}`, { icon: 'calendar' })),
        { key: 'other', label: 'Anderer Tag', icon: 'plus', action: { type: 'pick', slot: 'date' } },
      ],
    };
  }

  // From here on, answers need real connections.
  if (trip.offersStatus === 'loading') {
    return { topic: facts.time ? 'ready' : 'time', pending: true, paragraphs: [['Ich suche passende Verbindungen im Fahrplan …']], chips: [] };
  }
  if (trip.offersStatus === 'error') {
    return {
      topic: facts.time ? 'ready' : 'time',
      paragraphs: [[`Ich erreiche die Fahrplandaten gerade nicht (${trip.offersError}).`]],
      chips: [{ key: 'retry', label: 'Erneut versuchen', icon: 'route', primary: true, action: { type: 'retry' } }],
    };
  }

  if (!facts.time) {
    const day = dateText(trip.date.iso);
    if (!trip.pick) {
      const tomorrow = toIso(addDays(today(), 1));
      const none = noConnection(trip, facts);
      return {
        topic: 'time',
        paragraphs: [none.paragraph(capitalize(day), trip.date.iso === toIso(today()))],
        chips: [
          ...none.fixes,
          ...(trip.date.iso !== tomorrow ? [send('tomorrow', 'Morgen', 'morgen', { icon: 'calendar' })] : []),
          { key: 'date', label: 'Anderer Tag', icon: 'plus', action: { type: 'pick', slot: 'date' } },
        ],
      };
    }
    const { best, fastest } = trip.pick;
    const alternatives: Chip[] = [];
    if (fastest.duration < best.duration - 5) {
      alternatives.push(send(fastest.id, formatMinutes(fastest.dep), `um ${formatMinutes(fastest.dep)}`, { icon: 'clock', meta: `schnellste · ${formatDuration(fastest.duration)}` }));
    }
    return {
      topic: 'time',
      paragraphs: [
        [
          `Die beste Verbindung ${day} fährt um `,
          { strong: formatMinutes(best.dep) },
          ` – ${formatDuration(best.duration)}, ${transfersLabel(best.transfers)}. Passt das?`,
        ],
      ],
      chips: [
        send('best', `${formatMinutes(best.dep)} nehmen`, `um ${formatMinutes(best.dep)}`, { icon: 'check', primary: true }),
        ...alternatives,
        { key: 'other', label: 'Andere Zeit', icon: 'plus', action: { type: 'pick', slot: 'time' } },
        { key: 'arrival', label: 'Ankunftszeit angeben', icon: 'plus', action: { type: 'pick', slot: 'time', role: 'ankunft' } },
      ],
    };
  }

  // … then who travels (unless said) …
  if (!facts.travellers && !facts.travellersOpen && trip.pick) {
    return {
      topic: 'travellers',
      paragraphs: [['Wer reist mit?']],
      chips: [
        send('alone', 'Nur ich', 'allein', { icon: 'check', primary: true }),
        send('two', 'Zu zweit', 'zu zweit'),
        send('2a1k', '2 Erwachsene, 1 Kind', '2 Erwachsene und 1 Kind'),
        send('2a2k', '2 Erwachsene, 2 Kinder', '2 Erwachsene und 2 Kinder'),
        { key: 'dialog', label: 'Andere Reisende', icon: 'users', action: { type: 'travellers' } },
      ],
    };
  }

  if (facts.travellersOpen && trip.pick) {
    const who = facts.travellersOpen;
    return {
      topic: 'travellers',
      paragraphs: [[`Wer reist alles mit? Du hast „${who}“ geschrieben. Sag mir, wie viele Erwachsene und Kinder es sind, damit die Buchung stimmt.`]],
      chips: [
        { key: 'dialog', label: 'Reisende angeben', icon: 'users', primary: true, action: { type: 'travellers' } },
        send('2a1k', '2 Erwachsene, 1 Kind', '2 Erwachsene und 1 Kind'),
        send('2a2k', '2 Erwachsene, 2 Kinder', '2 Erwachsene und 2 Kinder'),
        send('2a3k', '2 Erwachsene, 3 Kinder', '2 Erwachsene und 3 Kinder'),
        send('2a', '2 Erwachsene', '2 Erwachsene'),
      ],
    };
  }

  // The discount is asked per booking platform: a BahnCard says nothing about the ÖBB Vorteilscard.
  const platform = trip.platform.id;
  if (!discountKnown(facts, platform) && trip.pick) {
    const t = facts.travellers;
    const many = !!t && t.reduce((n, g) => n + g.count, 0) > 1;
    const forPlatform = platform === DEFAULT_PLATFORM ? '' : `Für die Buchung bei ${platformName(platform)}${trip.platform.source === 'route' ? ` (${routeNote(platform)})` : ''}: `;
    return {
      topic: 'discount',
      paragraphs: [
        [`${forPlatform}${many ? 'Habt ihr' : 'Hast du'} ${CARD_QUESTION[platform]} oder eine andere Ermäßigung?`, ...(t ? [' Für ', { strong: travellersSummary(t) }, '.'] : [])],
      ],
      chips: [
        send('none', 'Keine Ermäßigung', 'keine Ermäßigung', { icon: 'check', primary: true }),
        ...cardsOf(platform).map((c) => send(c.id, c.label, c.label)),
        { key: 'travellers', label: 'Je Person angeben', icon: 'users', action: { type: 'travellers' } },
      ],
    };
  }

  // … and the class.
  if (!facts.options.class && trip.pick) {
    return {
      topic: 'class',
      paragraphs: [['In welcher Klasse möchtest du fahren?']],
      chips: [
        send('second', '2. Klasse', '2. Klasse', { icon: 'check', primary: true }),
        send('first', '1. Klasse', '1. Klasse'),
      ],
    };
  }

  const route = [trip.start?.station.name, ...trip.via.map((v) => v.name), trip.ziel.name].filter(Boolean) as string[];
  const when = `${dateText(trip.date.iso)}, ${trip.time!.role === 'ankunft' ? 'Ankunft bis' : 'ab'} ${formatMinutes(trip.time!.minutes)}`;
  const best = trip.pick?.best;
  const optionChips: Chip[] = [
    !facts.options.transfers && send('direct', 'ohne Umstieg', 'ohne Umstieg', { icon: 'plus' }),
    // Transfer pace: offer the other two once results are shown.
    facts.options.pace?.kind === 'pace' && facts.options.pace.mode === 'entspannt'
      ? null
      : send('relaxed', 'Entspannter umsteigen', 'entspannt umsteigen', { icon: 'plus' }),
    facts.options.pace?.kind === 'pace' && facts.options.pace.mode === 'effizient'
      ? null
      : send('fast', 'Knappere Umstiege', 'knappe Umstiege', { icon: 'plus' }),
  ].filter((c): c is Chip => !!c);

  if (!best) {
    const none = noConnection(trip, facts);
    return {
      topic: 'ready',
      paragraphs: [['Von ', { strong: route.join(' → ') }, ` finde ich ${when} leider keine passende Verbindung${none.constraint}.`]],
      chips: [
        ...none.fixes,
        { key: 'other', label: 'Andere Zeit', icon: 'plus', action: { type: 'pick', slot: 'time' } },
        { key: 'date', label: 'Anderer Tag', icon: 'plus', action: { type: 'pick', slot: 'date' } },
      ],
    };
  }

  const shift = (min: number) => formatMinutes(Math.min(23 * 60 + 59, Math.max(0, min)));
  const intro: MessagePart[] = trip.pick!.late
    ? [
        `Bis ${formatMinutes(trip.time!.minutes)} schaffst du es ${dateText(trip.date.iso)} leider nicht. Am frühesten bist du um `,
        { strong: formatMinutes(best.arr % 1440) },
        ' in ',
        { strong: trip.ziel.name },
        ':',
      ]
    : ['Hier sind die Verbindungen ', { strong: route.join(' → ') }, `, ${when}:`];
  // The list is paged in place (thread.ts shows the next connections); no new message is sent.
  const [earlier, later] = (['earlier', 'later'] as const).map(
    (dir): Chip => ({
      key: dir,
      label: dir === 'earlier' ? 'Frühere Verbindungen' : 'Spätere Verbindungen',
      meta: `ab ${shift(trip.time!.minutes + (dir === 'earlier' ? -MORE_STEP : MORE_STEP))}`,
      action: { type: 'more', dir },
    }),
  );
  return {
    topic: 'ready',
    paragraphs: [
      intro,
      facts.travellers
        ? ['Für ', { strong: travellersSummary(facts.travellers) }, `, ${discountsSummary(facts.travellers, platform)}.`]
        : ['Für ', { strong: '1 Person (27–64)' }, ', ohne Ermäßigung.'],
      ...(platform === DEFAULT_PLATFORM ? [] : [[`Buchung bei ${platformName(platform)}${trip.platform.source === 'route' ? ` (${routeNote(platform)})` : ''}. Über den Pfeil am Buchen-Knopf wählst du eine andere Plattform.`]]),
    ],
    offers: {
      key: trip.pick!.around.map((o) => o.id).join(','),
      list: trip.pick!.around,
      bestId: best.id,
      platform,
      links: Object.fromEntries(
        trip.pick!.around.map((o) => [o.id, bookingLinks(trip.start!.station, trip.ziel!, trip.date.iso, o, trip.options, trip.discountSaid)]),
      ),
      earlier,
      later,
    },
    chips: [
      { key: 'travellers', label: facts.travellers ? 'Reisende ändern' : 'Reisende & Ermäßigungen', icon: 'users', action: { type: 'travellers' } },
      ...optionChips,
      { key: 'reset', label: 'Neue Reise', icon: 'route', action: { type: 'reset' } },
    ],
  };
}

export function welcome(): Reply {
  return {
    topic: 'welcome',
    paragraphs: [['Hallo! Schreib mir einfach, wohin du möchtest, z. B. „morgen nach Berlin“. Den Rest klären wir zusammen.']],
    chips: popularDestinations(),
  };
}

/** First line of a reply: what was understood from the message, or that nothing was. */
export function acknowledge(changes: FactChange[], next: Reply): MessagePart[] | null {
  if (!changes.length) {
    return ['Das habe ich leider nicht verstanden. Versuch es z. B. mit „von München nach Berlin“ oder „um 15 Uhr“.'];
  }
  const changed = changes.some((c) => c.changed);
  // A result answering the full request needs no echo; a short adjustment ("ohne Umstieg") does.
  if (next.topic === 'ready' && !changed && changes.length > 2) return null;
  const text = changes.map((c) => c.text).join(', ');
  return [changed ? 'Geändert: ' : 'Alles klar: ', { strong: text }, endPeriod(text)];
}

/** "am Mi, 16.12." already ends with a period: avoid "16.12..". */
export const endPeriod = (text: string) => (text.endsWith('.') ? '' : '.');
