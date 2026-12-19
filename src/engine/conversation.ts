// Conversation state: what the user has said so far, merged across all chat messages.
// A later message overrides an earlier value for the same slot ("doch lieber nach Köln").
import { L } from '../i18n/lang';
import { STATION_BY_ID } from '../data/stations';
import { formatShort, relativeLabel } from './dates';
import { formatMinutes, labelFor } from './presentation';
import { PLATFORMS, platformOf, type PlatformId } from './platforms';
import { recognize, resolveRoles } from './recognize';
import { discountsSummary, groupsFromEntities, travellersSummary, whoLabel, type TravellerGroup } from './travellers';
import type { Entity, EntityValue, ResolvedEntity, Segment, StationRole, TimeRole } from './types';

/** Travellers and discount cards are combined into `travellers`; the rest are simple options. */
type OptionKind = 'transfers' | 'class' | 'product' | 'pace' | 'platform';

export interface Facts {
  start?: string;
  ziel?: string;
  via: string[];
  date?: string;
  time?: { minutes: number; role: TimeRole };
  options: Partial<Record<OptionKind, EntityValue>>;
  /** Said travellers; undefined means not said yet (the assistant asks). */
  travellers?: TravellerGroup[];
  /**
   * Platforms for which a discount was stated: a card of the platform, "keine Ermäßigung" or the
   * dialog (both cover every platform). For a platform missing here the assistant asks.
   */
  discountSaid?: PlatformId[];
  /** A group of unknown size was mentioned ("Familie"); the assistant asks who exactly travels. */
  travellersOpen?: string;
  /**
   * Only a count was said ("zu zweit", "two of us"): how many travel is known, their ages are not
   * (two adults, or one adult with a child?). The assistant asks before the discount.
   */
  travellersAgesOpen?: number;
}

export const EMPTY_FACTS: Facts = { via: [], options: {} };

/** A discount (or "keine Ermäßigung") was stated for this platform. */
export const discountKnown = (facts: Facts, platform: PlatformId) => !!facts.discountSaid?.includes(platform);

/** One understood piece of a message, used to acknowledge it ("Verstanden: nach Hamburg Hbf"). */
export interface FactChange {
  text: string;
  /** The slot had a different value before. */
  changed: boolean;
}

const stationName = (id: string) => STATION_BY_ID.get(id)?.name ?? id;

export function dateText(iso: string): string {
  const rel = relativeLabel(iso);
  return rel ? rel.toLowerCase() : `${L('am', 'on')} ${formatShort(iso)}`;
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
        changes.push({ text: `${L('von', 'from')} ${name}`, changed: !!prev.start && prev.start !== v.stationId });
        facts.start = v.stationId;
      } else if (e.role === 'via') {
        newVia.push(v.stationId);
        changes.push({ text: `${L('über', 'via')} ${name}`, changed: false });
      } else {
        changes.push({ text: `${L('nach', 'to')} ${name}`, changed: !!prev.ziel && prev.ziel !== v.stationId });
        facts.ziel = v.stationId;
      }
    } else if (v.kind === 'date') {
      changes.push({ text: dateText(v.iso), changed: !!prev.date && prev.date !== v.iso });
      facts.date = v.iso;
    } else if (v.kind === 'time') {
      const role = (e.role as TimeRole) ?? 'abfahrt';
      changes.push({
        text: `${role === 'ankunft' ? L('Ankunft bis', 'arriving by') : L('ab', 'from')} ${formatMinutes(v.minutes)}`,
        changed: !!prev.time && prev.time.minutes !== v.minutes,
      });
      facts.time = { minutes: v.minutes, role };
    } else if (v.kind !== 'passengers' && v.kind !== 'discount') {
      changes.push({ text: labelFor(v), changed: !!prev.options[v.kind] });
      facts.options[v.kind] = v;
    }
  }
  // Travellers of this message replace the earlier ones; a lone BahnCard updates them.
  const group = entities.find((e) => e.value.kind === 'passengers' && e.value.style === 'group')?.value;
  const knownPeople = entities.some((e) => e.value.kind === 'passengers' && e.value.style !== 'group');
  if (knownPeople) {
    facts.travellersOpen = undefined;
    const people = entities.flatMap((e) => (e.value.kind === 'passengers' && e.value.style !== 'group' ? [e.value] : []));
    const onlyCount = people.every((p) => p.style === 'zu' && !p.complete) && people[0].count >= 2;
    facts.travellersAgesOpen = onlyCount ? people[0].count : undefined;
  }
  else if (group?.kind === 'passengers') {
    facts.travellersOpen = group.who;
    changes.push({ text: `${L('mit', 'with')} ${whoLabel(group.who ?? '')}`, changed: false });
  }
  const travellers = groupsFromEntities(entities, prev.travellers);
  if (travellers) {
    const saysDiscount = entities.some((e) => e.value.kind === 'discount' || (e.value.kind === 'passengers' && e.value.complete));
    if (saysDiscount) {
      // "keine Ermäßigung" and the dialog answer for every platform; a card only for its own.
      const all = entities.some((e) => (e.value.kind === 'discount' && e.value.type === 'none') || (e.value.kind === 'passengers' && e.value.complete));
      const said = all
        ? PLATFORMS.map((p) => p.id)
        : entities.flatMap((e) => (e.value.kind === 'discount' && platformOf(e.value.type) ? [platformOf(e.value.type)!] : []));
      facts.discountSaid = [...new Set([...(prev.discountSaid ?? []), ...said])];
    }
    // Only acknowledge what was actually said: "allein" is not "ohne Ermäßigung".
    const saysPeople = knownPeople;
    // "zu zweit" is acknowledged as said, not as "2 Personen (27–64)": the ages are still open.
    const people = facts.travellersAgesOpen
      ? labelFor({ kind: 'passengers', count: facts.travellersAgesOpen, age: 'adult', style: 'zu' })
      : travellersSummary(travellers);
    const text = [saysPeople && people, saysDiscount && discountsSummary(travellers)].filter(Boolean).join(', ');
    // Answering the open ages of "zu zweit" completes the earlier statement, it does not change it.
    changes.push({ text, changed: !!prev.travellers && saysPeople && !prev.travellersAgesOpen });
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
