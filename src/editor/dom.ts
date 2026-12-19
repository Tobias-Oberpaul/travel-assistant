import { L } from '../i18n/lang';
// Bridges the contentEditable DOM and the segment model.
// Text nodes hold plain text, every recognised entity is a non-editable tag element.
import { labelFor, titleFor, toneFor } from '../engine/presentation';
import type { ResolvedEntity, Segment } from '../engine/types';

const CHEVRON =
  '<svg class="tag__chevron" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

const isTag = (node: Node): node is HTMLElement =>
  node.nodeType === Node.ELEMENT_NODE && !!(node as HTMLElement).dataset.entityId;

export function readSegments(root: HTMLElement): Segment[] {
  const out: Segment[] = [];
  const walk = (node: Node) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = (child as Text).data.replace(/\u00A0/g, ' ').replace(/\u200B/g, '');
        if (text) out.push({ type: 'text', text });
      } else if (isTag(child)) {
        out.push({ type: 'entity', id: child.dataset.entityId! });
      } else if ((child as HTMLElement).tagName === 'BR') {
        // Browsers add a <br> into empty editors; ignore it.
      } else {
        walk(child);
      }
    });
  };
  walk(root);
  // merge adjacent text
  const merged: Segment[] = [];
  for (const s of out) {
    const last = merged[merged.length - 1];
    if (s.type === 'text' && last?.type === 'text') last.text += s.text;
    else merged.push(s);
  }
  return merged;
}

/** True when the DOM only contains text nodes and tags at the top level. */
export function isNormalized(root: HTMLElement): boolean {
  let prevText = false;
  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      if (prevText) return false;
      prevText = true;
    } else if (isTag(child)) prevText = false;
    else return false;
  }
  return true;
}

function applyTagState(el: HTMLElement, entity: ResolvedEntity) {
  const tone = toneFor(entity.value.kind);
  el.className = `tag tag--${tone}`;
  el.dataset.kind = entity.value.kind;
  if (entity.role) el.dataset.role = entity.role;
  else delete el.dataset.role;
  const label = labelFor(entity.value);
  const button = el.querySelector('button')!;
  button.setAttribute('aria-label', `${titleFor(entity)}: ${label}, ${L('ändern', 'change')}`);
  const labelEl = el.querySelector('.tag__label')!;
  if (labelEl.textContent !== label) labelEl.textContent = label;
  // Times show whether they were understood as departure or arrival.
  const roleEl = el.querySelector<HTMLElement>('.tag__role')!;
  const key = entity.value.kind === 'time' ? (entity.role ?? 'abfahrt') : '';
  if (roleEl.dataset.key !== key) {
    roleEl.innerHTML = key === 'ankunft' ? ARRIVAL_ICON : key ? DEPARTURE_ICON : '';
    roleEl.dataset.key = key;
  }
}

const icon = (paths: string) =>
  `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
/** Arrow leaving a bar: departure. Arrow into a bar: arrival. */
const DEPARTURE_ICON = icon('<path d="M4 4v16"/><path d="M8 12h12"/><path d="m15 7 5 5-5 5"/>');
const ARRIVAL_ICON = icon('<path d="M20 4v16"/><path d="M4 12h12"/><path d="m11 7 5 5-5 5"/>');

function createTag(entity: ResolvedEntity): HTMLElement {
  const el = document.createElement('span');
  el.contentEditable = 'false';
  el.dataset.entityId = entity.id;
  el.innerHTML = `<button type="button" class="tag__button" aria-haspopup="listbox"><span class="tag__role"></span><span class="tag__label"></span>${CHEVRON}</button>`;
  applyTagState(el, entity);
  return el;
}

export function renderSegments(root: HTMLElement, segments: Segment[], resolved: Map<string, ResolvedEntity>, fresh: Set<string>) {
  const frag = document.createDocumentFragment();
  for (const s of segments) {
    if (s.type === 'text') frag.appendChild(document.createTextNode(s.text));
    else {
      const entity = resolved.get(s.id);
      if (!entity) continue;
      const tag = createTag(entity);
      if (fresh.has(s.id)) tag.classList.add('tag--fresh');
      frag.appendChild(tag);
    }
  }
  root.replaceChildren(frag);
  fresh.clear();
}

/** Updates labels and roles of existing tags without touching the caret. */
export function syncTags(root: HTMLElement, resolved: Map<string, ResolvedEntity>) {
  root.querySelectorAll<HTMLElement>('[data-entity-id]').forEach((el) => {
    const entity = resolved.get(el.dataset.entityId!);
    if (entity) {
      const fresh = el.classList.contains('tag--fresh');
      applyTagState(el, entity);
      if (fresh) el.classList.add('tag--fresh');
    }
  });
}

/** Logical length of a node: characters for text, 1 for a tag. */
function logicalLength(node: Node): number {
  if (node.nodeType === Node.TEXT_NODE) return (node as Text).data.replace(/\u200B/g, '').length;
  if (isTag(node)) return 1;
  let sum = 0;
  node.childNodes.forEach((c) => (sum += logicalLength(c)));
  return sum;
}

export function getCaret(root: HTMLElement): number | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.endContainer)) return null;
  // A caret inside a tag counts as "after the tag".
  const inTag = (range.endContainer.nodeType === Node.ELEMENT_NODE ? (range.endContainer as Element) : range.endContainer.parentElement)?.closest('[data-entity-id]');
  const pre = document.createRange();
  pre.setStart(root, 0);
  if (inTag && root.contains(inTag)) pre.setEndAfter(inTag);
  else pre.setEnd(range.endContainer, range.endOffset);
  return logicalLength(pre.cloneContents());
}

export function setCaret(root: HTMLElement, offset: number) {
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  let rest = offset;
  const children = Array.from(root.childNodes);
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.nodeType === Node.TEXT_NODE) {
      const len = (child as Text).data.length;
      if (rest <= len) {
        range.setStart(child, rest);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      rest -= len;
    } else {
      if (rest === 0) {
        range.setStartBefore(child);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      rest -= 1;
    }
  }
  range.selectNodeContents(root);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
}

/** Caret position in viewport coordinates (for the ghost completion). */
export function caretRect(): DOMRect | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0).cloneRange();
  range.collapse(true);
  const rects = range.getClientRects();
  if (rects.length) return rects[rects.length - 1];
  // Collapsed range at a node boundary has no rect in some browsers: measure the previous character.
  const node = range.startContainer;
  if (node.nodeType === Node.TEXT_NODE && range.startOffset > 0) {
    const probe = document.createRange();
    probe.setStart(node, range.startOffset - 1);
    probe.setEnd(node, range.startOffset);
    const r = probe.getBoundingClientRect();
    return new DOMRect(r.right, r.top, 0, r.height);
  }
  return null;
}
