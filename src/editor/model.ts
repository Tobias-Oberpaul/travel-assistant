import { mergeText, segLength } from '../engine/recognize';
import type { Segment } from '../engine/types';

export function docLength(segments: Segment[]): number {
  return segments.reduce((sum, s) => sum + segLength(s), 0);
}

/** Replaces the logical range [from, to) with `insert`. Entities inside the range are dropped. */
export function replaceRange(segments: Segment[], from: number, to: number, insert: Segment[]): Segment[] {
  const out: Segment[] = [];
  let pos = 0;
  let inserted = false;
  const put = () => {
    if (!inserted) out.push(...insert);
    inserted = true;
  };
  for (const s of segments) {
    const start = pos;
    const end = pos + segLength(s);
    pos = end;
    if (end <= from) {
      out.push(s);
      continue;
    }
    if (start >= to) {
      put();
      out.push(s);
      continue;
    }
    if (s.type === 'text') {
      if (from > start) out.push({ type: 'text', text: s.text.slice(0, from - start) });
      put();
      if (to < end) out.push({ type: 'text', text: s.text.slice(to - start) });
    } else put();
  }
  put();
  return mergeText(out);
}

/** Plain text with entities replaced by their current label. */
export function plainText(segments: Segment[], label: (id: string) => string): string {
  return segments.map((s) => (s.type === 'text' ? s.text : label(s.id))).join('');
}
