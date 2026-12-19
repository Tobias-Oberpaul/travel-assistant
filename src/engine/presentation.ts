import { getLang, L } from '../i18n/lang';
import { STATIONS, STATION_BY_ID, stationTypeLabel } from '../data/stations';
import { CARDS, PLATFORMS, cardLabel, platformCompany, platformName, platformOf } from './platforms';
import { AGE_GROUPS, groupLabel, whoLabel } from './travellers';
import { addDays, formatLong, formatShort, parseDateQuery, relativeLabel, toIso, today } from './dates';
import type { Entity, EntityKind, EntityValue, ResolvedEntity, StationRole, TimeRole } from './types';

export type Tone = 'station' | 'date' | 'time' | 'people' | 'option';

export function toneFor(kind: EntityKind): Tone {
  if (kind === 'station') return 'station';
  if (kind === 'date') return 'date';
  if (kind === 'time') return 'time';
  if (kind === 'passengers') return 'people';
  return 'option';
}

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

const ZU_DE = ['', 'allein', 'zu zweit', 'zu dritt', 'zu viert', 'zu fünft', 'zu sechst'];
const ZU_EN = ['', 'just me', 'two of us', 'three of us', 'four of us', 'five of us', 'six of us'];

export function passengersLabel(v: Extract<EntityValue, { kind: 'passengers' }>): string {
  if (v.style === 'group') return `${whoLabel(v.who ?? '')} (${L('wer?', 'who?')})`;
  const zu = getLang() === 'en' ? ZU_EN : ZU_DE;
  if (v.style === 'zu' && v.age === 'adult' && v.count < zu.length) return zu[v.count];
  return groupLabel(v.count, v.age, v.who);
}

/** Text shown inside the inline tag. */
export function labelFor(value: EntityValue): string {
  switch (value.kind) {
    case 'station':
      return STATION_BY_ID.get(value.stationId)?.name ?? '?';
    case 'date':
      return formatShort(value.iso);
    case 'time':
      return formatMinutes(value.minutes);
    case 'passengers':
      return passengersLabel(value);
    case 'transfers':
      if (value.max === 0) return L('ohne Umstieg', 'no changes');
      if (value.max === null) return L('beliebig umsteigen', 'changes are fine');
      return L(`max. ${value.max} ${value.max === 1 ? 'Umstieg' : 'Umstiege'}`, `at most ${value.max} ${value.max === 1 ? 'change' : 'changes'}`);
    case 'class':
      return L(`${value.n}. Klasse`, value.n === 1 ? 'first class' : 'second class');
    case 'product':
      return value.mode === 'fern'
        ? L('nur Fernverkehr', 'long-distance only')
        : value.mode === 'nah'
          ? L('nur Nahverkehr', 'regional trains only')
          : L('alle Verkehrsmittel', 'all trains');
    case 'pace':
      return value.mode === 'effizient'
        ? L('knappe Umstiege', 'tight connections')
        : value.mode === 'entspannt'
          ? L('entspannt umsteigen', 'relaxed transfers')
          : L('normale Umstiege', 'normal transfers');
    case 'discount':
      return cardLabel(value.type);
    case 'platform':
      return `${L('buchen bei', 'book with')} ${platformName(value.id)}`;
  }
}

/** Longer value for the summary cards. */
export function cardValueFor(value: EntityValue): string {
  if (value.kind === 'date') {
    const rel = relativeLabel(value.iso);
    return rel ? `${rel}, ${formatLong(value.iso).split(', ')[1]}` : formatLong(value.iso);
  }
  return labelFor(value);
}

export function titleFor(entity: ResolvedEntity): string {
  switch (entity.value.kind) {
    case 'station':
      return entity.role === 'start' ? L('Start', 'From') : entity.role === 'via' ? L('Über', 'Via') : L('Ziel', 'To');
    case 'date':
      return L('Reisetag', 'Travel day');
    case 'time':
      return entity.role === 'ankunft' ? L('Ankunftszeit', 'Arrival time') : L('Abfahrtszeit', 'Departure time');
    case 'passengers':
      return L('Reisende', 'Travellers');
    case 'transfers':
      return L('Umstiege', 'Changes');
    case 'class':
      return L('Klasse', 'Class');
    case 'product':
      return L('Verkehrsmittel', 'Trains');
    case 'pace':
      return L('Umstiegszeit', 'Transfer time');
    case 'discount':
      return L('Ermäßigung', 'Discount');
    case 'platform':
      return L('Buchen bei', 'Book with');
  }
}

const role = <T extends string>(id: T, de: string, en: string) => ({
  id,
  get label() {
    return L(de, en);
  },
});

export const STATION_ROLES: { id: StationRole; label: string }[] = [role('start', 'Start', 'From'), role('via', 'Über', 'Via'), role('ziel', 'Ziel', 'To')];

export const TIME_ROLES: { id: TimeRole; label: string }[] = [role('abfahrt', 'Abfahrt', 'Departure'), role('ankunft', 'Ankunft', 'Arrival')];

export interface PickerOption {
  key: string;
  label: string;
  meta?: string;
  icon?: 'train' | 'pin' | 'calendar' | 'clock';
  value: EntityValue;
}

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');

function matches(query: string, ...haystack: string[]): boolean {
  if (!query.trim()) return true;
  const q = normalize(query.trim());
  return haystack.some((h) => normalize(h).includes(q));
}

function parseTimeQuery(query: string): number | null {
  const m = query.trim().match(/^(\d{1,2})(?:[:.]?(\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function pickerOptions(entity: Entity, query: string): PickerOption[] {
  const v = entity.value;
  switch (v.kind) {
    case 'station': {
      // ~6 600 stations: without a query show the current city and the large cities; with a query
      // rank prefix hits and large cities first, and cap the list.
      const current = STATION_BY_ID.get(v.stationId);
      const q = normalize(query.trim());
      const rank = { hbf: 0, station: 1, city: 2 };
      const pool = q
        ? STATIONS.filter((s) => matches(query, s.name, s.city, ...(s.aliases ?? [])))
        : STATIONS.filter((s) => s.city === current?.city || !s.minor);
      const prefix = (s: (typeof STATIONS)[number]) =>
        q && [s.name, s.city, ...(s.aliases ?? [])].some((t) => normalize(t).startsWith(q)) ? 0 : 1;
      return pool
        .sort(
          (a, b) =>
            Number(b.city === current?.city && !q) - Number(a.city === current?.city && !q) ||
            prefix(a) - prefix(b) ||
            Number(!!a.minor) - Number(!!b.minor) ||
            a.city.localeCompare(b.city, 'de') ||
            rank[a.type] - rank[b.type] ||
            a.name.localeCompare(b.name, 'de'),
        )
        .slice(0, 50)
        .map((s) => ({
          key: s.id,
          label: s.name,
          meta: stationTypeLabel(s),
          icon: s.type === 'city' ? 'pin' : 'train',
          value: { kind: 'station', stationId: s.id },
        }));
    }
    case 'date': {
      const list: PickerOption[] = [];
      const parsed = parseDateQuery(query);
      if (parsed) {
        list.push({ key: `q-${parsed}`, label: formatLong(parsed), meta: relativeLabel(parsed), icon: 'calendar', value: { kind: 'date', iso: parsed } });
      }
      const base = today();
      for (let i = 0; i < 28; i++) {
        const iso = toIso(addDays(base, i));
        if (iso === parsed) continue;
        const label = formatLong(iso);
        const rel = relativeLabel(iso);
        if (!parsed && !matches(query, label, rel ?? '')) continue;
        list.push({ key: iso, label, meta: rel, icon: 'calendar', value: { kind: 'date', iso } });
      }
      // make sure the current value is always selectable
      if (!list.some((o) => o.value.kind === 'date' && o.value.iso === v.iso) && !query) {
        list.unshift({ key: v.iso, label: formatLong(v.iso), icon: 'calendar', value: v });
      }
      return list;
    }
    case 'time': {
      const list: PickerOption[] = [];
      const parsed = parseTimeQuery(query);
      if (parsed !== null) list.push({ key: `q-${parsed}`, label: formatMinutes(parsed), icon: 'clock', value: { kind: 'time', minutes: parsed } });
      const steps = new Set<number>();
      for (let m = 0; m < 24 * 60; m += 30) steps.add(m);
      steps.add(v.minutes);
      [...steps]
        .sort((a, b) => a - b)
        .forEach((m) => {
          if (m === parsed) return;
          const label = formatMinutes(m);
          if (parsed === null && !matches(query, label)) return;
          if (parsed !== null && !label.startsWith(query.trim().padStart(2, '0').slice(0, 2))) return;
          list.push({ key: String(m), label, icon: 'clock', value: { kind: 'time', minutes: m } });
        });
      return list;
    }
    case 'passengers': {
      // Same count with another age group first, then other counts of the current age group.
      const ages = AGE_GROUPS.map<PickerOption>((a) => ({
        key: `age-${a.id}`,
        label: v.who ? `${whoLabel(v.who)}, ${a.label}` : `${v.count} × ${a.label}`,
        value: { ...v, age: a.id },
      }));
      const counts = Array.from({ length: 9 }, (_, i) => i + 1)
        .filter((n) => n !== v.count && !v.who)
        .map<PickerOption>((n) => {
          const value: EntityValue = { ...v, count: n, style: v.style === 'zu' ? 'zu' : 'count' };
          return { key: `n-${n}`, label: labelFor(value), value };
        });
      return [...ages, ...counts].filter((o) => matches(query, o.label));
    }
    case 'transfers':
      return ([0, 1, 2, null] as const)
        .map<PickerOption>((max) => {
          const value: EntityValue = { kind: 'transfers', max };
          return { key: String(max), label: labelFor(value), value };
        })
        .filter((o) => matches(query, o.label));
    case 'class':
      return ([1, 2] as const)
        .map<PickerOption>((n) => ({ key: String(n), label: labelFor({ kind: 'class', n }), value: { kind: 'class', n } }))
        .filter((o) => matches(query, o.label));
    case 'product':
      return (['fern', 'nah', 'alle'] as const)
        .map<PickerOption>((mode) => {
          const value: EntityValue = { kind: 'product', mode };
          return { key: mode, label: labelFor(value), value };
        })
        .filter((o) => matches(query, o.label));
    case 'pace':
      return (['effizient', 'normal', 'entspannt'] as const)
        .map<PickerOption>((mode) => {
          const value: EntityValue = { kind: 'pace', mode };
          const meta =
            mode === 'effizient'
              ? L('schneller, mehr Risiko', 'faster, more risk')
              : mode === 'entspannt'
                ? L('mehr Luft beim Umsteigen', 'more time to change')
                : L('wie bahn.de', 'as on bahn.de');
          return { key: mode, label: labelFor(value), meta, value };
        })
        .filter((o) => matches(query, o.label));
    case 'discount':
      return ([...CARDS.map((c) => c.id), 'none'] as const)
        .map<PickerOption>((type) => {
          const value: EntityValue = { kind: 'discount', type };
          const platform = platformOf(type);
          return { key: type, label: labelFor(value), meta: platform ? platformCompany(platform) : undefined, value };
        })
        .filter((o) => matches(query, o.label));
    case 'platform':
      return PLATFORMS.map<PickerOption>((p) => {
        const value: EntityValue = { kind: 'platform', id: p.id };
        return { key: p.id, label: labelFor(value), meta: p.company, value };
      }).filter((o) => matches(query, o.label));
  }
}

export function sameValue(a: EntityValue, b: EntityValue): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
