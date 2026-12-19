import type { Facts } from '../engine/conversation';
import { toIso, today } from '../engine/dates';
import { labelFor, toneFor } from '../engine/presentation';
import { discountsSummary, travellersSummary } from '../engine/travellers';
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

  said('start', 'Start', facts.start ? station(facts.start) : undefined, sources.start, {
    slot: 'start',
    kind: 'station',
    suggest: station(trip.nearby[0]?.station.id ?? 'munchen-hbf'),
  });
  trip.via.forEach((v, i) => {
    const ref = sources.via[i];
    if (ref) pills.push({ key: `via-${i}`, label: 'Über', value: station(v.id), target: { type: 'source', ref } });
  });
  said('ziel', 'Ziel', facts.ziel ? station(facts.ziel) : undefined, sources.ziel, { slot: 'ziel', kind: 'station', suggest: station('berlin-hbf') });
  said('date', 'Tag', facts.date ? { kind: 'date', iso: facts.date } : undefined, sources.date, {
    slot: 'date',
    kind: 'date',
    suggest: { kind: 'date', iso: toIso(today()) },
  });
  said('time', facts.time?.role === 'ankunft' ? 'Ankunft' : facts.time ? 'Abfahrt' : 'Zeit', facts.time ? { kind: 'time', minutes: facts.time.minutes } : undefined, sources.time, {
    slot: 'time',
    kind: 'time',
    suggest: { kind: 'time', minutes: trip.pick?.best.dep ?? 12 * 60 },
  });

  pills.push({
    key: 'travellers',
    label: 'Reisende',
    // The discount is only shown once it was said; "allein" alone leaves it open.
    text: facts.travellers
      ? facts.discountSaid?.length
        ? `${travellersSummary(facts.travellers)} · ${discountsSummary(facts.travellers)}`
        : travellersSummary(facts.travellers)
      : facts.travellersOpen
        ? `${facts.travellersOpen} · Anzahl offen`
        : undefined,
    target: { type: 'travellers' },
  });

  for (const [kind, ref] of Object.entries(sources.options)) {
    const value = facts.options[kind as keyof Facts['options']];
    if (ref && value) pills.push({ key: `opt-${kind}`, label: 'Option', value, target: { type: 'source', ref } });
  }

  return (
    <section className="tripbar" aria-label="Deine Reise">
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
                  aria-label={text ? `${p.label}: ${text}, ändern` : `${p.label}: wählen, noch nicht angegeben`}
                  onClick={(e) => onOpen(p.key, p.target, e.currentTarget.parentElement!)}
                >
                  {p.value?.kind === 'time' && (
                    <span className="tag__role" aria-hidden="true">
                      <Icon name={facts.time?.role === 'ankunft' ? 'arrive' : 'depart'} size={14} />
                    </span>
                  )}
                  <span className="tag__label">{text ?? 'wählen'}</span>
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
