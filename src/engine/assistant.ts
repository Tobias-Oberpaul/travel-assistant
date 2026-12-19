// Builds the assistant's reply to a chat message: acknowledge what was understood, then ask
// for the next missing piece with suggested answers. Deterministic; no model involved.
import { getLang, L } from '../i18n/lang';
import { POPULAR_IDS, STATION_BY_ID, defaultStationForCity } from '../data/stations';
import { dateText, discountKnown, type FactChange, type Facts } from './conversation';
import { addDays, formatDay, formatShort, toIso, today } from './dates';
import { formatKm } from './geo';
import { formatDuration, transfersLabel, type Offer } from './offers';
import { bookingLinks, type BookingLink } from './booking';
import { DEFAULT_PLATFORM, cardsOf, platformName, type PlatformId } from './platforms';
import { formatMinutes } from './presentation';
import { discountsSummary, travellersSummary, whoLabel } from './travellers';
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
    ...(noTransfers ? [send('any-transfers', L('Auch mit Umstieg', 'Also with changes'), L('auch mit Umstieg', 'also with changes'), { icon: 'plus', primary: true })] : []),
    ...(hbf && hbf.type === 'hbf' && hbf.id !== start!.id && hbf.id !== trip.ziel?.id
      ? [send('start-hbf', `${L('Von', 'From')} ${hbf.name}`, `${L('von', 'from')} ${hbf.name}`, { icon: 'pin', primary: !noTransfers })]
      : []),
  ];
  return {
    fixes,
    /** " ohne Umstieg" for the sentence "… keine passende Verbindung ohne Umstieg". */
    constraint: noTransfers ? L(' ohne Umstieg', ' without changes') : '',
    /** "mehr" only fits today: later in the day nothing runs anymore, on another day nothing is missing. */
    paragraph: (day: string, today: boolean): MessagePart[] => [
      L(
        `${day} finde ich${trip.start ? ` ab ${trip.start.station.name}` : ''}${noTransfers ? ' ohne Umstieg' : ''} keine passende Verbindung${today ? ' mehr' : ''}.`,
        `${day} I can't find a suitable connection${trip.start ? ` from ${trip.start.station.name}` : ''}${noTransfers ? ' without changes' : ''}${today ? ' any more' : ''}.`,
      ),
    ],
  };
}

/** Why a platform was preselected by the route. */
const routeNote = (platform: PlatformId) =>
  platform === 'oebb' ? L('Fahrt innerhalb Österreichs', 'a trip within Austria') : L('Fahrt innerhalb der Schweiz', 'a trip within Switzerland');

/** What the discount question names per platform. */
const cardQuestion = (platform: PlatformId) =>
  ({
    db: L('eine BahnCard', 'a BahnCard'),
    sbb: L('ein Halbtax oder GA', 'a Halbtax or GA'),
    oebb: L('eine Vorteilscard', 'a Vorteilscard'),
  })[platform];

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
      return send(id, s.city, `${L('nach', 'to')} ${s.name}`, { icon: 'train' });
    });
}

/** The question for the next missing piece, in fixed order: destination → start → time → result. */
export function nextQuestion(trip: Trip, facts: Facts, location: LocationStatus): Reply {
  if (!trip.ziel) {
    return {
      topic: 'ziel',
      paragraphs: [[L('Wohin soll es gehen?', 'Where would you like to go?')]],
      chips: [...popularDestinations(facts.start), { key: 'other', label: L('Anderes Ziel', 'Other destination'), icon: 'plus', action: { type: 'pick', slot: 'ziel' } }],
    };
  }

  if (!facts.start) {
    if (location === 'locating' || location === 'idle') {
      return {
        topic: 'start',
        pending: true,
        paragraphs: [[L('Ich suche den nächsten Bahnhof zu deinem Standort …', 'Looking for the station nearest to you …')]],
        chips: [{ key: 'own', label: L('Start selbst angeben', 'Choose the start'), icon: 'plus', action: { type: 'pick', slot: 'start' } }],
      };
    }
    if (trip.start) {
      const simulated = trip.start.source === 'simulated';
      const [first, ...rest] = trip.nearby;
      return {
        topic: 'start',
        paragraphs: [
          [
            L('Startest du in ', 'Are you starting at '),
            { strong: first.station.name },
            '? ',
            simulated
              ? first.km === 0
                ? L('Dein Standort ist nicht verfügbar, deshalb schlage ich den Hauptbahnhof vor.', "Your location isn't available, so I'm suggesting the central station.")
                : L(
                    `Das ist der nächste Bahnhof zu deinem simulierten Standort (${formatKm(first.km)}), weil kein GPS verfügbar ist.`,
                    `It's the station nearest to your simulated location (${formatKm(first.km)}), because GPS isn't available.`,
                  )
              : L(`Das ist der nächste Bahnhof zu deinem Standort (${formatKm(first.km)} entfernt).`, `It's the station nearest to you (${formatKm(first.km)} away).`),
          ],
        ],
        chips: [
          send('yes', L(`Ja, ab ${first.station.name}`, `Yes, from ${first.station.name}`), L(`Ja, von ${first.station.name}`, `Yes, from ${first.station.name}`), { icon: 'check', primary: true }),
          ...rest.map((n) => send(n.station.id, n.station.name, `${L('von', 'from')} ${n.station.name}`, { icon: 'pin', meta: formatKm(n.km) })),
          { key: 'other', label: L('Anderer Bahnhof', 'Other station'), icon: 'plus', action: { type: 'pick', slot: 'start' } },
          ...(simulated ? [{ key: 'locate', label: L('Standort erneut abfragen', 'Ask for my location again'), icon: 'locate', action: { type: 'locate' } } as Chip] : []),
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
      paragraphs: [[L('An welchem Tag möchtest du fahren?', 'Which day would you like to travel?')]],
      chips: [
        send('today', L('Heute', 'Today'), L('heute', 'today'), { icon: 'calendar', primary: true }),
        send('tomorrow', L('Morgen', 'Tomorrow'), L('morgen', 'tomorrow'), { icon: 'calendar' }),
        send('dayafter', L('Übermorgen', 'Day after tomorrow'), L('übermorgen', 'the day after tomorrow'), { icon: 'calendar' }),
        ...extra.map((iso) => send(iso, formatShort(iso), `${L('am', 'on')} ${formatDay(iso)}`, { icon: 'calendar' })),
        { key: 'other', label: L('Anderer Tag', 'Other day'), icon: 'plus', action: { type: 'pick', slot: 'date' } },
      ],
    };
  }

  // From here on, answers need real connections.
  if (trip.offersStatus === 'loading') {
    return { topic: facts.time ? 'ready' : 'time', pending: true, paragraphs: [[L('Ich suche passende Verbindungen im Fahrplan …', 'Looking for connections in the timetable …')]], chips: [] };
  }
  if (trip.offersStatus === 'error') {
    return {
      topic: facts.time ? 'ready' : 'time',
      paragraphs: [[L(`Ich erreiche die Fahrplandaten gerade nicht (${trip.offersError}).`, `I can't reach the timetable right now (${trip.offersError}).`)]],
      chips: [{ key: 'retry', label: L('Erneut versuchen', 'Try again'), icon: 'route', primary: true, action: { type: 'retry' } }],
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
          ...(trip.date.iso !== tomorrow ? [send('tomorrow', L('Morgen', 'Tomorrow'), L('morgen', 'tomorrow'), { icon: 'calendar' })] : []),
          { key: 'date', label: L('Anderer Tag', 'Other day'), icon: 'plus', action: { type: 'pick', slot: 'date' } },
        ],
      };
    }
    const { best, fastest } = trip.pick;
    const alternatives: Chip[] = [];
    if (fastest.duration < best.duration - 5) {
      alternatives.push(
        send(fastest.id, formatMinutes(fastest.dep), `${L('um', 'at')} ${formatMinutes(fastest.dep)}`, { icon: 'clock', meta: `${L('schnellste', 'fastest')} · ${formatDuration(fastest.duration)}` }),
      );
    }
    return {
      topic: 'time',
      paragraphs: [
        [
          L(`Die beste Verbindung ${day} fährt um `, `The best connection ${day} leaves at `),
          { strong: formatMinutes(best.dep) },
          L(` – ${formatDuration(best.duration)}, ${transfersLabel(best.transfers)}. Passt das?`, ` – ${formatDuration(best.duration)}, ${transfersLabel(best.transfers)}. Does that work?`),
        ],
      ],
      chips: [
        send('best', L(`${formatMinutes(best.dep)} nehmen`, `Take ${formatMinutes(best.dep)}`), `${L('um', 'at')} ${formatMinutes(best.dep)}`, { icon: 'check', primary: true }),
        ...alternatives,
        { key: 'other', label: L('Andere Zeit', 'Other time'), icon: 'plus', action: { type: 'pick', slot: 'time' } },
        { key: 'arrival', label: L('Ankunftszeit angeben', 'Set an arrival time'), icon: 'plus', action: { type: 'pick', slot: 'time', role: 'ankunft' } },
      ],
    };
  }

  // … then who travels (unless said) …
  if (!facts.travellers && !facts.travellersOpen && trip.pick) {
    return {
      topic: 'travellers',
      paragraphs: [[L('Wer reist mit?', "Who's travelling?")]],
      chips: [
        send('alone', L('Nur ich', 'Just me'), L('allein', 'just me'), { icon: 'check', primary: true }),
        // Explicit ages: "zu zweit" alone could be an adult with a child, which would be asked again.
        send('two', L('2 Erwachsene', '2 adults'), L('2 Erwachsene', '2 adults')),
        send('2a1k', L('2 Erwachsene, 1 Kind', '2 adults, 1 child'), L('2 Erwachsene und 1 Kind', '2 adults and 1 child')),
        send('2a2k', L('2 Erwachsene, 2 Kinder', '2 adults, 2 children'), L('2 Erwachsene und 2 Kinder', '2 adults and 2 children')),
        { key: 'dialog', label: L('Andere Reisende', 'Other travellers'), icon: 'users', action: { type: 'travellers' } },
      ],
    };
  }

  if (facts.travellersOpen && trip.pick) {
    const who = facts.travellersOpen;
    return {
      topic: 'travellers',
      paragraphs: [
        [
          L(
            `Wer reist alles mit? Du hast „${who}“ geschrieben. Sag mir, wie viele Erwachsene und Kinder es sind, damit die Buchung stimmt.`,
            `Who exactly is travelling? You wrote "${whoLabel(who)}". Tell me how many adults and children, so the booking is right.`,
          ),
        ],
      ],
      chips: [
        { key: 'dialog', label: L('Reisende angeben', 'Set travellers'), icon: 'users', primary: true, action: { type: 'travellers' } },
        send('2a1k', L('2 Erwachsene, 1 Kind', '2 adults, 1 child'), L('2 Erwachsene und 1 Kind', '2 adults and 1 child')),
        send('2a2k', L('2 Erwachsene, 2 Kinder', '2 adults, 2 children'), L('2 Erwachsene und 2 Kinder', '2 adults and 2 children')),
        send('2a3k', L('2 Erwachsene, 3 Kinder', '2 adults, 3 children'), L('2 Erwachsene und 3 Kinder', '2 adults and 3 children')),
        send('2a', L('2 Erwachsene', '2 adults'), L('2 Erwachsene', '2 adults')),
      ],
    };
  }

  // "zu zweit" said how many, not who: two adults, or one with a child? Ages change the fare.
  if (facts.travellersAgesOpen && trip.pick) {
    const n = facts.travellersAgesOpen;
    const adults = (k: number) => (k === 1 ? L('1 Erwachsener', '1 adult') : L(`${k} Erwachsene`, `${k} adults`));
    const kids = (k: number) => (k === 1 ? L('1 Kind', '1 child') : L(`${k} Kinder`, `${k} children`));
    const mix = (a: number) => send(`${a}a${n - a}k`, `${adults(a)}, ${kids(n - a)}`, `${adults(a)} ${L('und', 'and')} ${kids(n - a)}`);
    const mixes = [n - 1, ...(n >= 3 ? [n >= 4 ? 2 : 1] : [])].filter((a, i, all) => a >= 1 && all.indexOf(a) === i);
    return {
      topic: 'travellers',
      paragraphs: [[L(`Seid ihr ${n} Erwachsene, oder reisen Kinder mit? Das Alter ändert den Preis.`, `Are you ${n} adults, or are children travelling too? Age changes the fare.`)]],
      chips: [
        send(`${n}a`, adults(n), adults(n), { icon: 'check', primary: true }),
        ...mixes.map(mix),
        { key: 'dialog', label: L('Alter angeben', 'Set ages'), icon: 'users', action: { type: 'travellers' } },
      ],
    };
  }

  // The discount is asked per booking platform: a BahnCard says nothing about the ÖBB Vorteilscard.
  const platform = trip.platform.id;
  if (!discountKnown(facts, platform) && trip.pick) {
    const t = facts.travellers;
    const many = !!t && t.reduce((n, g) => n + g.count, 0) > 1;
    const route = trip.platform.source === 'route' ? ` (${routeNote(platform)})` : '';
    const forPlatform = platform === DEFAULT_PLATFORM ? '' : L(`Für die Buchung bei ${platformName(platform)}${route}: `, `For booking with ${platformName(platform)}${route}: `);
    return {
      topic: 'discount',
      paragraphs: [
        [
          L(`${forPlatform}${many ? 'Habt ihr' : 'Hast du'} ${cardQuestion(platform)} oder eine andere Ermäßigung?`, `${forPlatform}Do you have ${cardQuestion(platform)} or another discount?`),
          ...(t ? [L(' Für ', ' For '), { strong: travellersSummary(t) }, '.'] : []),
        ],
      ],
      chips: [
        send('none', L('Keine Ermäßigung', 'No discount'), L('keine Ermäßigung', 'no discount'), { icon: 'check', primary: true }),
        ...cardsOf(platform).map((c) => send(c.id, c.label, c.label)),
        { key: 'travellers', label: L('Je Person angeben', 'Per person'), icon: 'users', action: { type: 'travellers' } },
      ],
    };
  }

  // … and the class.
  if (!facts.options.class && trip.pick) {
    return {
      topic: 'class',
      paragraphs: [[L('In welcher Klasse möchtest du fahren?', 'Which class would you like?')]],
      chips: [
        send('second', L('2. Klasse', 'Second class'), L('2. Klasse', 'second class'), { icon: 'check', primary: true }),
        send('first', L('1. Klasse', 'First class'), L('1. Klasse', 'first class')),
      ],
    };
  }

  const route = [trip.start?.station.name, ...trip.via.map((v) => v.name), trip.ziel.name].filter(Boolean) as string[];
  const when = `${dateText(trip.date.iso)}, ${trip.time!.role === 'ankunft' ? L('Ankunft bis', 'arriving by') : L('ab', 'from')} ${formatMinutes(trip.time!.minutes)}`;
  const best = trip.pick?.best;
  const optionChips: Chip[] = [
    !facts.options.transfers && send('direct', L('ohne Umstieg', 'no changes'), L('ohne Umstieg', 'no changes'), { icon: 'plus' }),
    // Transfer pace: offer the other two once results are shown.
    facts.options.pace?.kind === 'pace' && facts.options.pace.mode === 'entspannt'
      ? null
      : send('relaxed', L('Entspannter umsteigen', 'More time to change'), L('entspannt umsteigen', 'relaxed transfers'), { icon: 'plus' }),
    facts.options.pace?.kind === 'pace' && facts.options.pace.mode === 'effizient'
      ? null
      : send('fast', L('Knappere Umstiege', 'Tighter connections'), L('knappe Umstiege', 'tight connections'), { icon: 'plus' }),
  ].filter((c): c is Chip => !!c);

  if (!best) {
    const none = noConnection(trip, facts);
    return {
      topic: 'ready',
      paragraphs: [
        getLang() === 'en'
          ? ["Sorry, I can't find a suitable connection ", { strong: route.join(' → ') }, ` ${when}${none.constraint}.`]
          : ['Von ', { strong: route.join(' → ') }, ` finde ich ${when} leider keine passende Verbindung${none.constraint}.`],
      ],
      chips: [
        ...none.fixes,
        { key: 'other', label: L('Andere Zeit', 'Other time'), icon: 'plus', action: { type: 'pick', slot: 'time' } },
        { key: 'date', label: L('Anderer Tag', 'Other day'), icon: 'plus', action: { type: 'pick', slot: 'date' } },
      ],
    };
  }

  const shift = (min: number) => formatMinutes(Math.min(23 * 60 + 59, Math.max(0, min)));
  const intro: MessagePart[] = trip.pick!.late
    ? [
        L(
          `Bis ${formatMinutes(trip.time!.minutes)} schaffst du es ${dateText(trip.date.iso)} leider nicht. Am frühesten bist du um `,
          `Sorry, you can't make it by ${formatMinutes(trip.time!.minutes)} ${dateText(trip.date.iso)}. The earliest you can be `,
        ),
        ...(getLang() === 'en'
          ? ['in ', { strong: trip.ziel.name }, ' is at ', { strong: formatMinutes(best.arr % 1440) }, ':']
          : [{ strong: formatMinutes(best.arr % 1440) }, ' in ', { strong: trip.ziel.name }, ':']),
      ]
    : [L('Hier sind die Verbindungen ', 'Here are the connections '), { strong: route.join(' → ') }, `, ${when}:`];
  // The list is paged in place (thread.ts shows the next connections); no new message is sent.
  const [earlier, later] = (['earlier', 'later'] as const).map(
    (dir): Chip => ({
      key: dir,
      label: dir === 'earlier' ? L('Frühere Verbindungen', 'Earlier connections') : L('Spätere Verbindungen', 'Later connections'),
      meta: `${L('ab', 'from')} ${shift(trip.time!.minutes + (dir === 'earlier' ? -MORE_STEP : MORE_STEP))}`,
      action: { type: 'more', dir },
    }),
  );
  return {
    topic: 'ready',
    paragraphs: [
      intro,
      facts.travellers
        ? [L('Für ', 'For '), { strong: travellersSummary(facts.travellers) }, `, ${discountsSummary(facts.travellers, platform)}.`]
        : [L('Für ', 'For '), { strong: L('1 Person (27–64)', '1 person (27–64)') }, L(', ohne Ermäßigung.', ', no discount.')],
      ...(platform === DEFAULT_PLATFORM
        ? []
        : [
            [
              L(
                `Buchung bei ${platformName(platform)}${trip.platform.source === 'route' ? ` (${routeNote(platform)})` : ''}. Über den Pfeil am Buchen-Knopf wählst du eine andere Plattform.`,
                `Booking with ${platformName(platform)}${trip.platform.source === 'route' ? ` (${routeNote(platform)})` : ''}. The arrow on the Book button lets you choose another platform.`,
              ),
            ],
          ]),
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
      {
        key: 'travellers',
        label: facts.travellers ? L('Reisende ändern', 'Change travellers') : L('Reisende & Ermäßigungen', 'Travellers & discounts'),
        icon: 'users',
        action: { type: 'travellers' },
      },
      ...optionChips,
      { key: 'reset', label: L('Neue Reise', 'New trip'), icon: 'route', action: { type: 'reset' } },
    ],
  };
}

export function welcome(): Reply {
  return {
    topic: 'welcome',
    paragraphs: [[L('Hallo! Schreib mir einfach, wohin du möchtest, z. B. „morgen nach Berlin“. Den Rest klären wir zusammen.', 'Hi! Just tell me where you want to go, e.g. "tomorrow to Berlin". We\'ll sort out the rest together.')]],
    chips: popularDestinations(),
  };
}

/** First line of a reply: what was understood from the message, or that nothing was. */
export function acknowledge(changes: FactChange[], next: Reply): MessagePart[] | null {
  if (!changes.length) {
    return [L('Das habe ich leider nicht verstanden. Versuch es z. B. mit „von München nach Berlin“ oder „um 15 Uhr“.', 'Sorry, I didn\'t get that. Try e.g. "from Munich to Berlin" or "at 3 pm".')];
  }
  const changed = changes.some((c) => c.changed);
  // A result answering the full request needs no echo; a short adjustment ("ohne Umstieg") does.
  if (next.topic === 'ready' && !changed && changes.length > 2) return null;
  const text = changes.map((c) => c.text).join(', ');
  return [changed ? L('Geändert: ', 'Changed: ') : L('Alles klar: ', 'Got it: '), { strong: text }, endPeriod(text)];
}

/** "am Mi, 16.12." already ends with a period: avoid "16.12..". */
export const endPeriod = (text: string) => (text.endsWith('.') ? '' : '.');
