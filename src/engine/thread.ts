// Derives the whole chat from the stored messages. Assistant replies are not stored: each one is
// recomputed from the facts said up to its position, so editing a tag in an earlier message
// updates every reply after it.
import { L, type Lang } from '../i18n/lang';
import { acknowledge, MORE_STEP, nextQuestion, welcome, type LocationStatus, type MessagePart, type Reply } from './assistant';
import { bookingLinks } from './booking';
import type { Offer } from './offers';
import { formatMinutes } from './presentation';
import { EMPTY_FACTS, mergeFacts, type Facts } from './conversation';
import type { Position } from './geo';
import { resolveRoles } from './recognize';
import { buildTrip, offersAt, type PositionSource, type Trip } from './trip';
import type { Entity, ResolvedEntity, Segment, StationRole } from './types';

export interface StoredUserMessage {
  id: string;
  role: 'user';
  segments: Segment[];
  entities: Map<string, Entity>;
  /** Role hint at the time of sending ("Weilheim" answered the start question). */
  hint?: StationRole;
  /** Language the message was written in: its direction words ("von"/"from") decide the roles. */
  lang?: Lang;
}

export interface StoredAssistantMessage {
  id: string;
  role: 'assistant';
  /** Still showing the typing indicator after sending. */
  typing: boolean;
  /** How often "Frühere / Spätere Verbindungen" was used on this reply's list. */
  more?: { earlier: number; later: number };
}

export type StoredMessage = StoredUserMessage | StoredAssistantMessage;

export type ThreadItem =
  | (StoredUserMessage & { resolved: Map<string, ResolvedEntity> })
  | (StoredAssistantMessage & { intro: MessagePart[] | null; reply: Reply });

/** The tag in a sent message that currently provides a fact. */
export interface SourceRef {
  messageId: string;
  entityId: string;
}

export interface FactSources {
  start?: SourceRef;
  ziel?: SourceRef;
  via: SourceRef[];
  date?: SourceRef;
  time?: SourceRef;
  options: Partial<Record<string, SourceRef>>;
}

export interface Thread {
  items: ThreadItem[];
  facts: Facts;
  /** Where each fact comes from, so the trip bar can edit the original tag. */
  sources: FactSources;
  /** Resolved tags per sent message or refinement id (for pickers). */
  resolvedById: Map<string, Map<string, ResolvedEntity>>;
}

/** Mirrors the slot assignment of `mergeFacts`. */
function trackSources(sources: FactSources, messageId: string, entities: ResolvedEntity[]): FactSources {
  const next: FactSources = { ...sources, via: [...sources.via], options: { ...sources.options } };
  const via: SourceRef[] = [];
  for (const e of entities) {
    const ref = { messageId, entityId: e.id };
    const kind = e.value.kind;
    if (kind === 'station') {
      if (e.role === 'start') next.start = ref;
      else if (e.role === 'via') via.push(ref);
      else next.ziel = ref;
    } else if (kind === 'date') next.date = ref;
    else if (kind === 'time') next.time = ref;
    else if (kind !== 'passengers' && kind !== 'discount') next.options[kind] = ref; // travellers are edited as a whole
  }
  if (via.length) next.via = via;
  return next;
}

export function deriveThread(
  messages: StoredMessage[],
  position: Position | null,
  positionSource: PositionSource | null,
  location: LocationStatus,
): Thread {
  let facts = EMPTY_FACTS;
  let sources: FactSources = { via: [], options: {} };
  let changes: ReturnType<typeof mergeFacts>['changes'] | null = null;
  const items: ThreadItem[] = [];
  const resolvedById = new Map<string, Map<string, ResolvedEntity>>();

  for (const m of messages) {
    if (m.role === 'user') {
      const resolved = resolveRoles(m.segments, m.entities, m.hint, m.lang ?? 'de');
      const ordered = m.segments.flatMap((s) => (s.type === 'entity' && resolved.has(s.id) ? [resolved.get(s.id)!] : []));
      ({ facts, changes } = mergeFacts(facts, ordered));
      sources = trackSources(sources, m.id, ordered);
      resolvedById.set(m.id, resolved);
      items.push({ ...m, resolved });
    } else if (changes === null) {
      items.push({ ...m, intro: null, reply: welcome() });
    } else {
      const trip = buildTrip(facts, position, positionSource);
      const base = nextQuestion(trip, facts, location);
      const reply = m.more ? withMore(base, trip, m.more) : base;
      items.push({ ...m, intro: acknowledge(changes!, base), reply });
    }
  }
  return { items, facts, sources, resolvedById };
}

const LAST_MINUTE = 23 * 60 + 45;


/**
 * "Frühere / Spätere Verbindungen" page through the day: the list is replaced by the next
 * `size` connections before or after it, it does not grow. Pages are counted from the answer's own
 * list (`page` = later presses − earlier presses; going back returns to the answer). The pool is the
 * answer's timetable plus shifted requests (MORE_STEP minutes apart), all cached.
 */
function withMore(reply: Reply, trip: Trip, more: { earlier: number; later: number }): Reply {
  const offers = reply.offers;
  if (!offers || !trip.time || !trip.start || !trip.ziel || !offers.list.length) return reply;
  const base = trip.time.minutes;
  const size = offers.list.length;
  const page = more.later - more.earlier;
  const back = Math.max(-page, 0);
  const forward = Math.max(page, 0);

  const byId = new Map<string, Offer>();
  for (const o of [...trip.offers, ...offers.list]) byId.set(o.id, o);
  let loading: 'earlier' | 'later' | undefined;
  // Enough requests to fill the page and to know whether another page exists.
  const steps = (n: number) => 2 * n + 1;
  for (const [dir, n] of [['earlier', back], ['later', forward]] as const) {
    if (!n) continue;
    for (let k = 1; k <= steps(n); k++) {
      const r = offersAt(trip, base + (dir === 'earlier' ? -k : k) * MORE_STEP);
      if (r.status === 'loading') loading = dir;
      for (const o of r.offers) if (!byId.has(o.id)) byId.set(o.id, o);
    }
  }
  const pool = [...byId.values()].sort((a, b) => a.dep - b.dep || a.arr - b.arr);
  const origin = Math.max(0, pool.findIndex((o) => o.id === offers.list[0].id));
  const start = Math.max(0, origin + page * size);
  const list = pool.slice(start, start + size);
  if (!list.length) return { ...reply, offers: { ...offers, loading } };

  const links = { ...offers.links };
  for (const o of list) links[o.id] ??= bookingLinks(trip.start.station, trip.ziel, trip.date.iso, o, trip.options, trip.discountSaid);

  const hasEarlier = start > 0 || base - steps(back) * MORE_STEP > 0;
  const hasLater = start + size < pool.length || base + steps(forward) * MORE_STEP < LAST_MINUTE;
  const at = (i: number, fallback: number) =>
    `${L('ab', 'from')} ${formatMinutes(Math.max(0, Math.min(LAST_MINUTE, pool[i]?.dep ?? fallback)) % 1440)}`;
  return {
    ...reply,
    offers: {
      ...offers,
      list,
      links,
      loading,
      earlier:
        offers.earlier && hasEarlier
          ? { ...offers.earlier, meta: at(Math.max(0, start - size), base + (page - 1) * MORE_STEP) }
          : undefined,
      later:
        offers.later && hasLater ? { ...offers.later, meta: at(start + size, base + (page + 1) * MORE_STEP) } : undefined,
    },
  };
}
