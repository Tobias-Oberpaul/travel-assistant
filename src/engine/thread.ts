// Derives the whole chat from the stored messages. Assistant replies are not stored: each one is
// recomputed from the facts said up to its position, so editing a tag in an earlier message
// updates every reply after it.
import { acknowledge, MORE_STEP, nextQuestion, welcome, type LocationStatus, type MessagePart, type Reply } from './assistant';
import { bookingLink } from './booking';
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
    else if (kind !== 'passengers' && kind !== 'bahncard') next.options[kind] = ref; // travellers are edited as a whole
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
      const resolved = resolveRoles(m.segments, m.entities, m.hint);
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
 * Adds the connections requested with "Frühere / Spätere Verbindungen" to the reply's list:
 * one shifted timetable request per step (MORE_STEP minutes), merged and in departure order.
 * The best offer stays the one of the answer.
 */
function withMore(reply: Reply, trip: Trip, more: { earlier: number; later: number }): Reply {
  const offers = reply.offers;
  if (!offers || !trip.time || !trip.start || !trip.ziel) return reply;
  const base = trip.time.minutes;
  const byId = new Map(offers.list.map((o) => [o.id, o]));
  let loading: 'earlier' | 'later' | undefined;
  for (const dir of ['earlier', 'later'] as const) {
    for (let k = 1; k <= more[dir]; k++) {
      const r = offersAt(trip, base + (dir === 'earlier' ? -k : k) * MORE_STEP);
      if (r.status === 'loading') loading = dir;
      for (const o of r.offers) if (!byId.has(o.id)) byId.set(o.id, o);
    }
  }
  const first = Math.min(...offers.list.map((o) => o.dep));
  const last = Math.max(...offers.list.map((o) => o.dep));
  // Only what lies before / after the shown list, so the answer itself does not change.
  const list = [...byId.values()]
    .filter((o) => offers.list.includes(o) || (more.earlier && o.dep < first) || (more.later && o.dep > last))
    .sort((a, b) => a.dep - b.dep || a.arr - b.arr);
  const links = { ...offers.links };
  for (const o of list) links[o.id] ??= bookingLink(trip.start.station, trip.ziel, trip.date.iso, o, trip.options);
  const nextEarlier = base - (more.earlier + 1) * MORE_STEP;
  const nextLater = base + (more.later + 1) * MORE_STEP;
  const reached = (m: number) => `ab ${formatMinutes(Math.max(0, Math.min(LAST_MINUTE, m)))}`;
  return {
    ...reply,
    offers: {
      ...offers,
      list,
      links,
      loading,
      // At the start or end of the day there is nothing more to add.
      earlier: offers.earlier && base - more.earlier * MORE_STEP > 0 ? { ...offers.earlier, meta: reached(nextEarlier) } : undefined,
      later: offers.later && base + more.later * MORE_STEP < LAST_MINUTE ? { ...offers.later, meta: reached(nextLater) } : undefined,
    },
  };
}
