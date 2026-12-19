import { L } from '../i18n/lang';
import type { Facts } from '../engine/conversation';
import { toIso, today } from '../engine/dates';
import { labelFor, toneFor } from '../engine/presentation';
import { discountsSummary, travellersSummary, whoLabel } from '../engine/travellers';
import type { FactSources, SourceRef } from '../engine/thread';
import type { Trip } from '../engine/trip';
import type { EntityValue, EntityKind } from '../engine/types';
import { Icon } from './Icons';

export type EmptySlot = 'start' | 'ziel' | 'date' | 'time';

/** What a click on a trip-bar tag should edit. */
export type TripBarTarget =
  | { type: 'source'; ref: SourceRef }
  /**
   * Not said yet: the picker opens without a selection. `suggest` only orders the options
   * (nearest station first, today, best-offer time) and is never shown as a value.
   */
  | { type: 'empty'; slot: EmptySlot; kind: EntityKind; suggest: EntityValue }
  /** Opens the travellers dialog. */
  | { type: 'travellers' };

interface Pill {
  key: string;
  label: string;
  value?: EntityValue;
  /** Display text when the pill is not a single entity (travellers). */
  text?: string;
  target: TripBarTarget;
}

interface Props {
  trip: Trip;
  facts: Facts;
  sources: FactSources;
  /** Key of the pill whose picker is open. */
  openKey?: string;
  onOpen(key: string, target: TripBarTarget, anchor: HTMLElement): void;
}

/**
 * Always-visible state of the trip. Only what was actually said is shown; the tags mirror the
 * tags in the chat and open the same picker. Missing values stay empty.
 */
export function TripBar({ trip, facts, sources, openKey, onOpen }: Props) {
  const station = (id: string): EntityValue => ({ kind: 'station', stationId: id });
  const pills: Pill[] = [];
  const said = (key: string, label: string, value: EntityValue | undefined, ref: SourceRef | undefined, empty: Omit<Extract<TripBarTarget, { type: 'empty' }>, 'type'>) =>
    pills.push(value && ref ? { key, label, value, target: { type: 'source', ref } } : { key, label, target: { type: 'empty', ...empty } });

  said('start', L('Start', 'From'), facts.start ? station(facts.start) : undefined, sources.start, {
    slot: 'start',
    kind: 'station',
    suggest: station(trip.nearby[0]?.station.id ?? 'munchen-hbf'),
  });
  trip.via.forEach((v, i) => {
    const ref = sources.via[i];
    if (ref) pills.push({ key: `via-${i}`, label: L('Über', 'Via'), value: station(v.id), target: { type: 'source', ref } });
  });
  said('ziel', L('Ziel', 'To'), facts.ziel ? station(facts.ziel) : undefined, sources.ziel, { slot: 'ziel', kind: 'station', suggest: station('berlin-hbf') });
  said('date', L('Tag', 'Day'), facts.date ? { kind: 'date', iso: facts.date } : undefined, sources.date, {
    slot: 'date',
    kind: 'date',
    suggest: { kind: 'date', iso: toIso(today()) },
  });
  said('time', facts.time?.role === 'ankunft' ? L('Ankunft', 'Arrival') : facts.time ? L('Abfahrt', 'Departure') : L('Zeit', 'Time'), facts.time ? { kind: 'time', minutes: facts.time.minutes } : undefined, sources.time, {
    slot: 'time',
    kind: 'time',
    suggest: { kind: 'time', minutes: trip.pick?.best.dep ?? 12 * 60 },
  });

  pills.push({
    key: 'travellers',
    label: L('Reisende', 'Travellers'),
    // The discount is only shown once it was said; "allein" alone leaves it open.
    text: facts.travellersAgesOpen
      ? `${labelFor({ kind: 'passengers', count: facts.travellersAgesOpen, age: 'adult', style: 'zu' })} · ${L('Alter offen', 'ages?')}`
      : facts.travellers
      ? facts.discountSaid?.length
        ? `${travellersSummary(facts.travellers)} · ${discountsSummary(facts.travellers)}`
        : travellersSummary(facts.travellers)
      : facts.travellersOpen
        ? `${whoLabel(facts.travellersOpen)} · ${L('Anzahl offen', 'how many?')}`
        : undefined,
    target: { type: 'travellers' },
  });

  for (const [kind, ref] of Object.entries(sources.options)) {
    const value = facts.options[kind as keyof Facts['options']];
    if (ref && value) pills.push({ key: `opt-${kind}`, label: L('Option', 'Option'), value, target: { type: 'source', ref } });
  }

  return (
    <section className="tripbar" aria-label={L('Deine Reise', 'Your trip')}>
      <ul>
        {pills.map((p) => {
          const text = p.text ?? (p.value ? labelFor(p.value) : undefined);
          const empty = !text;
          return (
            <li key={p.key} className={`pill${empty ? ' pill--empty' : ''}`}>
              <span className="pill__label">{p.label}</span>
              <span className={`tag tag--${p.value ? toneFor(p.value.kind) : p.target.type === 'travellers' ? 'people' : 'option'}${openKey === p.key ? ' tag--open' : ''}${empty ? ' tag--empty' : ''}`}>
                <button
                  type="button"
                  className="tag__button"
                  aria-haspopup="dialog"
                  aria-expanded={openKey === p.key}
                  // The visible text is part of the name, so voice control ("klicke wählen") finds it.
                  aria-label={text ? `${p.label}: ${text}, ${L('ändern', 'change')}` : `${p.label}: ${L('wählen, noch nicht angegeben', 'choose, not given yet')}`}
                  onClick={(e) => onOpen(p.key, p.target, e.currentTarget.parentElement!)}
                >
                  {p.value?.kind === 'time' && (
                    <span className="tag__role" aria-hidden="true">
                      <Icon name={facts.time?.role === 'ankunft' ? 'arrive' : 'depart'} size={14} />
                    </span>
                  )}
                  <span className="tag__label">{text ?? L('wählen', 'choose')}</span>
                  <Icon name={text ? 'chevron' : 'plus'} size={14} className="tag__chevron" />
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
