// Rule-based recognition of travel information in free text (German or English). No LLM involved.
// The language decides the rules (rules-de.ts, rules-en.ts); the engine here is the same for both.
import { getLang, L, type Lang } from '../i18n/lang';
import { RULES_DE, ROLES_DE } from './rules-de';
import { RULES_EN, ROLES_EN } from './rules-en';
import type { RawMatch, RoleWords, Rule } from './rules-shared';
import type { Entity, EntityValue, ResolvedEntity, Segment, StationRole, TimeRole } from './types';

const isGroupValue = (v: EntityValue) => v.kind === 'passengers' && v.style === 'group';
const isPeopleValue = (v: EntityValue) => v.kind === 'passengers' && v.style !== 'group';

/** The rules and role words of the language the text is written in. */
const rulesOf = (lang: Lang): Rule[] => (lang === 'en' ? RULES_EN : RULES_DE);
export const rolesOf = (lang: Lang): RoleWords => (lang === 'en' ? ROLES_EN : ROLES_DE);

function findMatches(text: string, ignored: ReadonlySet<string>, lang: Lang): RawMatch[] {
  const all: RawMatch[] = [];
  for (const rule of rulesOf(lang)) {
    rule.regex.lastIndex = 0;
    const found: RegExpExecArray[] = [];
    if (rule.scan) found.push(...rule.scan(text));
    else {
      let r: RegExpExecArray | null;
      while ((r = rule.regex.exec(text))) {
        if (r[0].length === 0) rule.regex.lastIndex++;
        else found.push(r);
      }
    }
    for (const m of found) {
      if (ignored.has(m[0].toLowerCase())) continue;
      const value = rule.toValue(m);
      if (!value) continue;
      const match = m;
      all.push({
        start: m.index,
        end: m.index + m[0].length,
        value,
        extendable: rule.extendable ? (pending) => rule.extendable!(match, pending) : undefined,
      });
    }
  }
  // Longest match wins, then earliest.
  all.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const picked: RawMatch[] = [];
  for (const m of all) {
    if (picked.every((p) => m.end <= p.start || m.start >= p.end)) picked.push(m);
  }
  return picked.sort((a, b) => a.start - b.start);
}

/**
 * normal: commit matches the user has finished typing (followed by a space or punctuation)
 * idle:   additionally commit matches that are only waiting for a possible extension
 * force:  commit everything, including a match right at the caret (on blur / programmatic input)
 */
export type RecognizeMode = 'normal' | 'idle' | 'force';

/** Unique across hot reloads and messages (a module counter would restart on reload). */
export const newEntityId = () => `e-${crypto.randomUUID()}`;

export interface RecognizeResult {
  segments: Segment[];
  created: Entity[];
  /** New caret position (logical offset), if the caret was moved by replacements. */
  caret: number | null;
  /** Group tags ("Familie") turned back into text because the message names who travels. */
  unwrapped: number;
}

/** Logical length: text counts characters, an entity counts as one position. */
export const segLength = (s: Segment) => (s.type === 'text' ? s.text.length : 1);

/**
 * Turns finished matches inside text segments into entity segments.
 * `caret` is a logical offset (see segLength); `ignored` holds lower-cased spellings the user
 * explicitly kept as plain text.
 */
export function recognize(
  segments: Segment[],
  caret: number | null,
  mode: RecognizeMode,
  ignored: ReadonlySet<string> = new Set(),
  /** Entities already in `segments`, to see what the rest of the message says. */
  existing: ReadonlyMap<string, Entity> = new Map(),
  lang: Lang = getLang(),
): RecognizeResult {
  const out: Segment[] = [];
  const created: Entity[] = [];
  let pos = 0;
  let caretOut = caret;
  let shift = 0; // characters removed so far by replacements

  segments.forEach((seg, index) => {
    if (seg.type === 'entity') {
      out.push(seg);
      pos += 1;
      return;
    }
    const text = seg.text;
    const isLast = index === segments.length - 1;
    let cursor = 0;
    for (const m of findMatches(text, ignored, lang)) {
      const absStart = pos + m.start;
      const absEnd = pos + m.end;
      const after = text.slice(m.end);
      const boundary = after === '' ? mode === 'force' || !isLast : /^[\s,.;:!?)]/.test(after) || text[m.end - 1] === '.';
      if (!boundary) continue;
      if (mode !== 'force' && caret !== null && caret >= absStart && caret <= absEnd) continue;
      if (mode !== 'force' && m.extendable && caret !== null && caret > absEnd && caret <= pos + text.length) {
        const pending = text.slice(m.end, caret - pos);
        const waiting = m.extendable(pending);
        if (waiting && (mode === 'normal' || /\S/.test(pending))) continue;
      }
      if (m.start > cursor) out.push({ type: 'text', text: text.slice(cursor, m.start) });
      const entity: Entity = { id: newEntityId(), value: m.value, source: text.slice(m.start, m.end) };
      created.push(entity);
      out.push({ type: 'entity', id: entity.id });
      const removed = m.end - m.start - 1;
      if (caretOut !== null && caret !== null) {
        if (caret >= absEnd) caretOut -= removed;
        else if (caret > absStart) caretOut = absStart - shift + 1;
      }
      shift += removed;
      cursor = m.end;
    }
    if (cursor < text.length) out.push({ type: 'text', text: text.slice(cursor) });
    pos += text.length;
  });

  // "mit Familie, das heißt mit Frau und 2 Kindern": once the message names who travels, a group
  // tag of unknown size ("Familie (wer?)") is no open question anymore and goes back to plain text.
  const valueOf = (id: string) => created.find((e) => e.id === id) ?? existing.get(id);
  const entityOf = (s: Segment) => (s.type === 'entity' ? valueOf(s.id) : undefined);
  let unwrapped = 0;
  let final = out;
  if (out.some((s) => { const e = entityOf(s); return !!e && isPeopleValue(e.value); })) {
    final = [];
    let at = 0;
    let caretShift = 0;
    for (const s of out) {
      const e = entityOf(s);
      if (e && isGroupValue(e.value)) {
        final.push({ type: 'text', text: e.source });
        if (caretOut !== null && caretOut > at) caretShift += e.source.length - 1;
        // A tag created in this very pass never reached the editor: nothing to re-render for it.
        const i = created.indexOf(e);
        if (i >= 0) created.splice(i, 1);
        else unwrapped++;
      } else final.push(s);
      at += segLength(s);
    }
    if (caretOut !== null) caretOut += caretShift;
  }

  return { segments: mergeText(final), created, caret: caretOut, unwrapped };
}

export function mergeText(segments: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const s of segments) {
    const last = out[out.length - 1];
    if (s.type === 'text' && last?.type === 'text') last.text += s.text;
    else if (s.type === 'text' && s.text === '') continue;
    else out.push(s.type === 'text' ? { ...s } : s);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Role resolution: decides from the surrounding sentence whether a station is
// start or destination and whether a time means departure or arrival.
// ---------------------------------------------------------------------------

const PLACEHOLDER = '\u2022';
/** Marks the time being resolved. */
const SELF = '\u25C6';
/** Marks another time of the same text: a hint word next to it belongs to that time. */
const OTHER_TIME = '\u25C7';

/**
 * @param hint role for a single station without any direction word, e.g. "start" when the
 *             assistant has just asked "Von wo fährst du los?" and the answer is only "Weilheim".
 */
export function resolveRoles(
  segments: Segment[],
  entities: Map<string, Entity>,
  hint?: StationRole,
  /** The language the message was written in (its direction words), not the one shown now. */
  lang: Lang = getLang(),
): Map<string, ResolvedEntity> {
  const words = rolesOf(lang);
  const q = (w: string) => L(`„${w}“`, `"${w}"`);
  const resolved = new Map<string, ResolvedEntity>();
  // Flatten the document, entities become a placeholder character.
  let flat = '';
  const positions = new Map<string, number>();
  for (const s of segments) {
    if (s.type === 'text') flat += s.text;
    else {
      positions.set(s.id, flat.length);
      flat += entities.get(s.id)?.value.kind === 'time' ? OTHER_TIME : PLACEHOLDER;
    }
  }

  const unresolvedStations: ResolvedEntity[] = [];
  const stationOrder: ResolvedEntity[] = [];

  for (const s of segments) {
    if (s.type !== 'entity') continue;
    const entity = entities.get(s.id);
    if (!entity) continue;
    const at = positions.get(s.id)!;
    const before = flat.slice(0, at);
    const after = flat.slice(at + 1);
    const r: ResolvedEntity = { ...entity };

    if (entity.value.kind === 'station') {
      stationOrder.push(r);
      if (entity.roleOverride) {
        r.role = entity.roleOverride;
        r.reason = L('Manuell festgelegt', 'Set by hand');
      } else {
        const prep = before.match(words.stationPrep)?.[1]?.toLowerCase();
        const post = words.stationPost ? after.match(words.stationPost)?.[1]?.toLowerCase() : undefined;
        const role: StationRole | undefined = post || (prep && words.start.has(prep)) ? 'start' : prep && words.via.has(prep) ? 'via' : prep ? 'ziel' : undefined;
        if (role) {
          r.role = role;
          r.reason = `${L('Erkannt an', 'Recognised from')} ${q(post ? `… ${post}` : `${prep} …`)}`;
        } else unresolvedStations.push(r);
      }
    }

    if (entity.value.kind === 'time') {
      if (entity.roleOverride) {
        r.role = entity.roleOverride;
        r.reason = L('Manuell festgelegt', 'Set by hand');
      } else {
        const split = new RegExp(`[.;!?]|${words.clauses.source}`, 'iu');
        const clauseBefore = before.split(split).pop() ?? '';
        const clauseAfter = after.split(split)[0] ?? '';
        // ◆ marks the time itself, • marks other entities: "bis •" (a station) is not an arrival hint.
        // Both kinds in one text ("Abfahrt um 9 Ankunft spätestens …" without a comma): the word closer
        // to the time wins.
        const hint = (before: string, after: string) => {
          const text = `${before}${SELF}${after}`;
          const arrival = text.match(words.arrival);
          const departure = text.match(words.departure);
          const distance = (m: RegExpMatchArray) => Math.abs((m.index ?? 0) + m[1].length / 2 - before.length);
          if (arrival && (!departure || distance(arrival) < distance(departure))) return { role: 'ankunft' as TimeRole, word: arrival[1] };
          if (departure) return { role: 'abfahrt' as TimeRole, word: departure[1] };
          return null;
        };
        // The own clause first. Without a hint word there, the nearest other clause of the sentence
        // counts, unless it has a time of its own: in "gegen 14:00, soll ich dort ankommen" the word
        // follows after the comma, in "um 9 losfahren, um 14:00 …" "losfahren" belongs to 9.
        const sentence = `${before.split(/[.!?;]/).pop() ?? ''}${SELF}${after.split(/[.!?;]/)[0] ?? ''}`;
        const clauses = sentence.split(words.clauses);
        const own = clauses.findIndex((c) => c.includes(SELF));
        const near = (d: number) => [clauses[own + d], clauses[own - d]].filter((c): c is string => !!c && !c.includes(OTHER_TIME));
        let found = hint(clauseBefore, clauseAfter);
        for (let d = 1; !found && d < clauses.length; d++) {
          for (const c of near(d)) found = found ?? hint('', c);
        }
        r.role = found?.role ?? 'abfahrt';
        r.reason = found ? `${L('Erkannt an', 'Recognised from')} ${q(found.word)}` : L('Standardannahme: Abfahrt', 'Assumed: departure');
      }
    }

    resolved.set(entity.id, r);
  }

  // Stations without a preposition: fill the free slots in reading order.
  if (unresolvedStations.length) {
    const hasStart = stationOrder.some((s) => s.role === 'start');
    const hasZiel = stationOrder.some((s) => s.role === 'ziel');
    const free: StationRole[] = [];
    if (unresolvedStations.length === 1 && !hasStart && !hasZiel) free.push(hint ?? 'ziel');
    else {
      if (!hasStart) free.push('start');
      if (!hasZiel) free.push('ziel');
    }
    const fromHint = unresolvedStations.length === 1 && !hasStart && !hasZiel && hint;
    unresolvedStations.forEach((s, i) => {
      s.role = free[i] ?? 'via';
      s.reason = fromHint ? L('Antwort auf die letzte Frage', 'Answer to the last question') : L('Aus der Reihenfolge abgeleitet', 'From the order of the places');
    });
  }

  return resolved;
}
