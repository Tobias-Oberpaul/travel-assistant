// Conversation state: what the user has said so far, merged across all chat messages.
// A later message overrides an earlier value for the same slot ("doch lieber nach Köln").
import { STATION_BY_ID } from '../data/stations';
import { formatShort, relativeLabel } from './dates';
import { formatMinutes, labelFor } from './presentation';
import { recognize, resolveRoles } from './recognize';
import { discountsSummary, groupsFromEntities, travellersSummary, type TravellerGroup } from './travellers';
import type { Entity, EntityValue, ResolvedEntity, Segment, StationRole, TimeRole } from './types';

/** Travellers and BahnCards are combined into `travellers`; the rest are simple options. */
type OptionKind = 'transfers' | 'class' | 'product' | 'pace';

export interface Facts {
  start?: string;
  ziel?: string;
  via: string[];
  date?: string;
  time?: { minutes: number; role: TimeRole };
  options: Partial<Record<OptionKind, EntityValue>>;
  /** Said travellers; undefined means not said yet (the assistant asks). */
  travellers?: TravellerGroup[];
  /** A discount was stated (a BahnCard, "keine Ermäßigung" or the dialog). Otherwise the assistant asks. */
  discountSaid?: boolean;
  /** A group of unknown size was mentioned ("Familie"); the assistant asks who exactly travels. */
  travellersOpen?: string;
}

export const EMPTY_FACTS: Facts = { via: [], options: {} };

/** One understood piece of a message, used to acknowledge it ("Verstanden: nach Hamburg Hbf"). */
export interface FactChange {
  text: string;
  /** The slot had a different value before. */
  changed: boolean;
}

const stationName = (id: string) => STATION_BY_ID.get(id)?.name ?? id;

export function dateText(iso: string): string {
  const rel = relativeLabel(iso);
  return rel ? rel.toLowerCase() : `am ${formatShort(iso)}`;
}

export function mergeFacts(prev: Facts, entities: ResolvedEntity[]): { facts: Facts; changes: FactChange[] } {
  const facts: Facts = { ...prev, via: [...prev.via], options: { ...prev.options } };
  const changes: FactChange[] = [];
  const newVia: string[] = [];

  for (const e of entities) {
    const v = e.value;
    if (v.kind === 'station') {
      const name = stationName(v.stationId);
      if (e.role === 'start') {
        changes.push({ text: `von ${name}`, changed: !!prev.start && prev.start !== v.stationId });
        facts.start = v.stationId;
      } else if (e.role === 'via') {
        newVia.push(v.stationId);
        changes.push({ text: `über ${name}`, changed: false });
      } else {
        changes.push({ text: `nach ${name}`, changed: !!prev.ziel && prev.ziel !== v.stationId });
        facts.ziel = v.stationId;
      }
    } else if (v.kind === 'date') {
      changes.push({ text: dateText(v.iso), changed: !!prev.date && prev.date !== v.iso });
      facts.date = v.iso;
    } else if (v.kind === 'time') {
      const role = (e.role as TimeRole) ?? 'abfahrt';
      changes.push({
        text: `${role === 'ankunft' ? 'Ankunft bis' : 'ab'} ${formatMinutes(v.minutes)}`,
        changed: !!prev.time && prev.time.minutes !== v.minutes,
      });
      facts.time = { minutes: v.minutes, role };
    } else if (v.kind !== 'passengers' && v.kind !== 'bahncard') {
      changes.push({ text: labelFor(v), changed: !!prev.options[v.kind] });
      facts.options[v.kind] = v;
    }
  }
  // Travellers of this message replace the earlier ones; a lone BahnCard updates them.
  const group = entities.find((e) => e.value.kind === 'passengers' && e.value.style === 'group')?.value;
  const knownPeople = entities.some((e) => e.value.kind === 'passengers' && e.value.style !== 'group');
  if (knownPeople) facts.travellersOpen = undefined;
  else if (group?.kind === 'passengers') {
    facts.travellersOpen = group.who;
    changes.push({ text: `mit ${group.who}`, changed: false });
  }
  const travellers = groupsFromEntities(entities, prev.travellers);
  if (travellers) {
    const saysDiscount = entities.some(
      (e) => e.value.kind === 'bahncard' || (e.value.kind === 'passengers' && e.value.complete),
    );
    if (saysDiscount) facts.discountSaid = true;
    // Only acknowledge what was actually said: "allein" is not "ohne Ermäßigung".
    const saysPeople = knownPeople;
    const text = [saysPeople && travellersSummary(travellers), saysDiscount && discountsSummary(travellers)].filter(Boolean).join(', ');
    changes.push({ text, changed: !!prev.travellers && saysPeople });
    facts.travellers = travellers;
  }
  if (newVia.length) facts.via = newVia; // a new route replaces earlier stops
  // A start equal to the destination makes no sense: the newer statement wins.
  if (facts.start && facts.start === facts.ziel) {
    if (entities.some((e) => e.value.kind === 'station' && e.role === 'start')) facts.ziel = undefined;
    else facts.start = undefined;
  }
  return { facts, changes };
}

export interface ParsedMessage {
  segments: Segment[];
  entities: ResolvedEntity[];
}

/** Recognises a complete message (used for answer chips; typed messages come from the editor). */
export function parseMessage(text: string, hint?: StationRole): ParsedMessage {
  const { segments, created } = recognize([{ type: 'text', text }], null, 'force');
  const map = new Map<string, Entity>(created.map((e) => [e.id, e]));
  const resolved = resolveRoles(segments, map, hint);
  return { segments, entities: segments.flatMap((s) => (s.type === 'entity' ? [resolved.get(s.id)!] : [])) };
}
