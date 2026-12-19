// Travellers: groups of people with an age group and discount cards, as in the DB booking dialog.
import { L } from '../i18n/lang';
import { cardLabel, platformOf, type Discount, type PlatformId } from './platforms';
import type { Entity, EntityValue, ResolvedEntity, Segment } from './types';

export type { Discount };
export type AgeGroup = 'baby' | 'kid' | 'youth' | 'adult' | 'senior';

export interface TravellerGroup {
  count: number;
  age: AgeGroup;
  /** Cards held by these people, at most one per platform; empty means no discount. */
  discounts: Exclude<Discount, 'none'>[];
  /** "Tochter", "Frau" … when the group came from a companion phrase. */
  who?: string;
  /** The person writing ("ich"), added implicitly for "mit meinem Sohn". */
  speaker?: boolean;
}

const ageGroup = (id: AgeGroup, de: string, en: string, short: string) => ({
  id,
  short,
  get label() {
    return L(de, en);
  },
});

export const AGE_GROUPS: { id: AgeGroup; label: string; short: string }[] = [
  ageGroup('baby', 'Kind (0–5 Jahre)', 'Child (0–5 years)', '0–5'),
  ageGroup('kid', 'Kind (6–14 Jahre)', 'Child (6–14 years)', '6–14'),
  ageGroup('youth', 'Person (15–26 Jahre)', 'Person (15–26 years)', '15–26'),
  ageGroup('adult', 'Person (27–64 Jahre)', 'Person (27–64 years)', '27–64'),
  ageGroup('senior', 'Person (ab 65 Jahre)', 'Person (65+ years)', '65+'),
];

/**
 * English names of the companion and group nouns. `who` is stored in German ("Tochter") whatever
 * language the message was written in, so trips stay readable after a language switch.
 */
const WHO_EN: Record<string, string> = {
  Frau: 'wife', Mann: 'husband', Partnerin: 'partner', Partner: 'partner', Freundin: 'girlfriend', Freund: 'friend',
  Mutter: 'mother', Vater: 'father', Mama: 'mum', Papa: 'dad', Schwester: 'sister', Bruder: 'brother',
  Kollegin: 'colleague', Kollege: 'colleague', Oma: 'grandma', Opa: 'grandpa', Sohn: 'son', Tochter: 'daughter',
  Kind: 'child', Baby: 'baby', Eltern: 'parents', Großeltern: 'grandparents', Familie: 'family', Kinder: 'children',
  Freunde: 'friends', Freundinnen: 'friends', Gruppe: 'group', Leute: 'people', Kolleginnen: 'colleagues',
};
/** The companion or group noun in the current language ("Tochter" / "daughter"). */
export const whoLabel = (who: string) => L(who, WHO_EN[who] ?? who);

export const DEFAULT_TRAVELLERS: TravellerGroup[] = [{ count: 1, age: 'adult', discounts: [], speaker: true }];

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
  if (who) return `${whoLabel(who)} (${ageShort(age)})`;
  const noun = isChild(age)
    ? count === 1 ? L('Kind', 'child') : L('Kinder', 'children')
    : count === 1 ? L('Person', 'person') : L('Personen', 'people');
  return `${count} ${noun} (${ageShort(age)})`;
}

/**
 * The dialog result as a chat message: "[2 Personen (27–64)] mit [BahnCard 50] und [Vorteilscard Classic], [1 Kind (6–14)]".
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
    if (i > 0) segments.push({ type: 'text', text: i === groups.length - 1 ? L(' und ', ' and ') : ', ' });
    add({ kind: 'passengers', count: g.count, age: g.age, style: 'count', complete: true }, groupLabel(g.count, g.age));
    g.discounts.forEach((d, j) => {
      segments.push({ type: 'text', text: j === 0 ? L(' mit ', ' with ') : L(' und ', ' and ') });
      add({ kind: 'discount', type: d }, cardLabel(d));
    });
  });
  return { segments, entities };
}

/** "2 Personen (27–64), 1 Kind (6–14)" – counts merged per age group. */
export function travellersSummary(groups: TravellerGroup[]): string {
  const total = groups.reduce((n, g) => n + g.count, 0);
  if (total === 1 && groups[0].age === 'adult') return L('1 Person', '1 person');
  const byAge = new Map<AgeGroup, number>();
  for (const g of groups) byAge.set(g.age, (byAge.get(g.age) ?? 0) + g.count);
  // Adults first, children last – the way people describe a group.
  const order: AgeGroup[] = ['adult', 'senior', 'youth', 'kid', 'baby'];
  return order
    .filter((a) => byAge.has(a))
    .map((a) => groupLabel(byAge.get(a)!, a))
    .join(', ');
}

/** The cards in use ("BahnCard 50 und Halbtax"); with `platform` only that platform's cards count. */
export function discountsSummary(groups: TravellerGroup[], platform?: PlatformId): string {
  const used = [...new Set(groups.filter((g) => !isChild(g.age)).flatMap((g) => g.discounts))].filter(
    (d) => !platform || platformOf(d) === platform,
  );
  return used.length ? used.map(cardLabel).join(L(' und ', ' and ')) : L('ohne Ermäßigung', 'no discount');
}

/** The card of `platform` these travellers hold, if any (the first non-child group's card wins). */
export const cardFor = (g: TravellerGroup, platform: PlatformId) => g.discounts.find((d) => platformOf(d) === platform);

/** Sets a card and replaces another card of the same platform. */
function addCard(g: TravellerGroup, d: Exclude<Discount, 'none'>) {
  g.discounts = [...g.discounts.filter((x) => platformOf(x) !== platformOf(d)), d];
}

/**
 * Builds the traveller groups of one message, in the order of its entities.
 * - "mit meiner Tochter" / "mit 2 Kindern" without an adult adds the writer as one adult.
 * - A card right after a group belongs to it (several cards of different platforms may follow);
 *   otherwise it applies to every non-child group that has no card of that platform yet.
 * Returns null when the message says nothing about travellers.
 */
export function groupsFromEntities(entities: ResolvedEntity[], prev: TravellerGroup[] | undefined): TravellerGroup[] | null {
  // Groups of unknown size ("Familie") are asked for separately and do not form traveller groups.
  const known = entities.filter((e) => !(e.value.kind === 'passengers' && e.value.style === 'group'));
  const relevant = known.filter((e) => e.value.kind === 'passengers' || e.value.kind === 'discount');
  if (!relevant.length) return null;

  const groups: TravellerGroup[] = [];
  const general: Exclude<Discount, 'none'>[] = [];
  let last: TravellerGroup | undefined;
  for (const e of relevant) {
    const v = e.value as Extract<EntityValue, { kind: 'passengers' | 'discount' }>;
    if (v.kind === 'passengers') {
      last = { count: v.count, age: v.age, discounts: [], who: v.who };
      groups.push(last);
    } else {
      const d = v.type;
      if (d === 'none') last = undefined; // "keine Ermäßigung" adds no card
      else if (last && !isChild(last.age)) addCard(last, d);
      else {
        general.push(d);
        last = undefined;
      }
    }
  }

  const passengers = known.filter((e) => e.value.kind === 'passengers').map((e) => e.value as Extract<EntityValue, { kind: 'passengers' }>);
  let result: TravellerGroup[];
  if (!passengers.length) {
    // Only a discount: keep the people that were said before.
    result = (prev ?? DEFAULT_TRAVELLERS).map((g) => ({ ...g, discounts: [...g.discounts] }));
  } else {
    const explicitAdults = passengers.some((p) => p.style !== 'companion' && !isChild(p.age));
    const needsWriter = !explicitAdults && !passengers.some((p) => p.style === 'zu' || p.complete);
    result = needsWriter ? [{ count: 1, age: 'adult', discounts: [], speaker: true }, ...groups] : groups;
  }
  // "zu zweit mit meiner Tochter" is the writer and the daughter: the count includes the people named
  // with it, it does not add to them. Observation (user, 2026-12-19): it gave three travellers.
  const zuIndex = passengers.findIndex((p) => p.style === 'zu' && !p.complete);
  if (zuIndex >= 0 && passengers.length > 1) {
    const zu = passengers[zuIndex];
    const others = passengers.reduce((n, p, i) => (i === zuIndex ? n : n + p.count), 0);
    const g = result.find((x) => x.count === zu.count && x.age === 'adult' && !x.who && !x.speaker);
    if (g) {
      g.count = Math.max(1, zu.count - others);
      g.speaker = true;
    }
  }
  for (const d of general) for (const g of result) if (!isChild(g.age) && !cardFor(g, platformOf(d)!)) g.discounts = [...g.discounts, d];
  return result;
}

