// Travellers: groups of people with an age group and a discount, as in the DB booking dialog.
import type { Entity, EntityValue, ResolvedEntity, Segment } from './types';

export type AgeGroup = 'baby' | 'kid' | 'youth' | 'adult' | 'senior';
export type Discount = 'none' | 'bc25' | 'bc50' | 'bc100';

export interface TravellerGroup {
  count: number;
  age: AgeGroup;
  discount: Discount;
  /** "Tochter", "Frau" … when the group came from a companion phrase. */
  who?: string;
  /** The person writing ("ich"), added implicitly for "mit meinem Sohn". */
  speaker?: boolean;
}

export const AGE_GROUPS: { id: AgeGroup; label: string; short: string }[] = [
  { id: 'baby', label: 'Kind (0–5 Jahre)', short: '0–5' },
  { id: 'kid', label: 'Kind (6–14 Jahre)', short: '6–14' },
  { id: 'youth', label: 'Person (15–26 Jahre)', short: '15–26' },
  { id: 'adult', label: 'Person (27–64 Jahre)', short: '27–64' },
  { id: 'senior', label: 'Person (ab 65 Jahre)', short: '65+' },
];

export const DISCOUNTS: { id: Discount; label: string }[] = [
  { id: 'none', label: 'keine Ermäßigung' },
  { id: 'bc25', label: 'BahnCard 25' },
  { id: 'bc50', label: 'BahnCard 50' },
  { id: 'bc100', label: 'BahnCard 100' },
];

export const DEFAULT_TRAVELLERS: TravellerGroup[] = [{ count: 1, age: 'adult', discount: 'none', speaker: true }];

export function ageFromYears(years: number): AgeGroup {
  if (years <= 5) return 'baby';
  if (years <= 14) return 'kid';
  if (years <= 26) return 'youth';
  if (years <= 64) return 'adult';
  return 'senior';
}

const isChild = (age: AgeGroup) => age === 'baby' || age === 'kid';
const ageShort = (age: AgeGroup) => AGE_GROUPS.find((a) => a.id === age)!.short;

/** Label of one group: "2 Personen (27–64)", "1 Kind (6–14)", "Tochter (6–14)". */
export function groupLabel(count: number, age: AgeGroup, who?: string): string {
  if (who) return `${who} (${ageShort(age)})`;
  const noun = isChild(age) ? (count === 1 ? 'Kind' : 'Kinder') : count === 1 ? 'Person' : 'Personen';
  return `${count} ${noun} (${ageShort(age)})`;
}

export const discountLabel = (d: Discount) => DISCOUNTS.find((x) => x.id === d)!.label;

/**
 * The dialog result as a chat message: "[2 Personen (27–64)] mit [BahnCard 50], [1 Kind (6–14)]".
 * The entities carry the exact groups, so recognition does not have to guess.
 */
export function travellersMessage(groups: TravellerGroup[], newId: () => string) {
  const segments: Segment[] = [];
  const entities: Entity[] = [];
  const add = (value: EntityValue, source: string) => {
    const e: Entity = { id: newId(), value, source };
    entities.push(e);
    segments.push({ type: 'entity', id: e.id });
  };
  groups.forEach((g, i) => {
    if (i > 0) segments.push({ type: 'text', text: i === groups.length - 1 ? ' und ' : ', ' });
    add({ kind: 'passengers', count: g.count, age: g.age, style: 'count', complete: true }, groupLabel(g.count, g.age));
    if (g.discount !== 'none') {
      segments.push({ type: 'text', text: ' mit ' });
      add({ kind: 'bahncard', type: g.discount }, discountLabel(g.discount));
    }
  });
  return { segments, entities };
}

/** "2 Personen (27–64), 1 Kind (6–14)" – counts merged per age group. */
export function travellersSummary(groups: TravellerGroup[]): string {
  const total = groups.reduce((n, g) => n + g.count, 0);
  if (total === 1 && groups[0].age === 'adult') return '1 Person';
  const byAge = new Map<AgeGroup, number>();
  for (const g of groups) byAge.set(g.age, (byAge.get(g.age) ?? 0) + g.count);
  // Adults first, children last – the way people describe a group.
  const order: AgeGroup[] = ['adult', 'senior', 'youth', 'kid', 'baby'];
  return order
    .filter((a) => byAge.has(a))
    .map((a) => groupLabel(byAge.get(a)!, a))
    .join(', ');
}

export function discountsSummary(groups: TravellerGroup[]): string {
  const used = [...new Set(groups.filter((g) => !isChild(g.age)).map((g) => g.discount))];
  if (!used.length || (used.length === 1 && used[0] === 'none')) return 'ohne Ermäßigung';
  return used.filter((d) => d !== 'none').map(discountLabel).join(' und ');
}

/**
 * Builds the traveller groups of one message, in the order of its entities.
 * - "mit meiner Tochter" / "mit 2 Kindern" without an adult adds the writer as one adult.
 * - A BahnCard right after a group belongs to it; otherwise it applies to every non-child group.
 * Returns null when the message says nothing about travellers.
 */
export function groupsFromEntities(entities: ResolvedEntity[], prev: TravellerGroup[] | undefined): TravellerGroup[] | null {
  // Groups of unknown size ("Familie") are asked for separately and do not form traveller groups.
  const known = entities.filter((e) => !(e.value.kind === 'passengers' && e.value.style === 'group'));
  const relevant = known.filter((e) => e.value.kind === 'passengers' || e.value.kind === 'bahncard');
  if (!relevant.length) return null;

  const groups: TravellerGroup[] = [];
  const general: Discount[] = [];
  let last: TravellerGroup | undefined;
  for (const e of relevant) {
    const v = e.value as Extract<EntityValue, { kind: 'passengers' | 'bahncard' }>;
    if (v.kind === 'passengers') {
      last = { count: v.count, age: v.age, discount: 'none', who: v.who };
      groups.push(last);
    } else {
      const d: Discount = v.type;
      if (last && !isChild(last.age) && last.discount === 'none') last.discount = d;
      else general.push(d);
      last = undefined;
    }
  }

  const passengers = known.filter((e) => e.value.kind === 'passengers').map((e) => e.value as Extract<EntityValue, { kind: 'passengers' }>);
  let result: TravellerGroup[];
  if (!passengers.length) {
    // Only a discount: keep the people that were said before.
    result = (prev ?? DEFAULT_TRAVELLERS).map((g) => ({ ...g }));
  } else {
    const explicitAdults = passengers.some((p) => p.style !== 'companion' && !isChild(p.age));
    const needsWriter = !explicitAdults && !passengers.some((p) => p.style === 'zu' || p.complete);
    result = needsWriter ? [{ count: 1, age: 'adult', discount: 'none', speaker: true }, ...groups] : groups;
  }
  for (const d of general) for (const g of result) if (!isChild(g.age) && g.discount === 'none') g.discount = d;
  return result;
}

