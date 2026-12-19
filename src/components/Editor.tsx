import { L } from '../i18n/lang';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { caretRect, getCaret, isNormalized, readSegments, renderSegments, setCaret, syncTags } from '../editor/dom';
import { docLength, replaceRange } from '../editor/model';
import { complete, ghostSuffix, type CompletionResult } from '../engine/autocomplete';
import { mergeText, newEntityId, recognize, resolveRoles, type RecognizeMode } from '../engine/recognize';
import type { NearbyStation } from '../engine/geo';
import type { Entity, ResolvedEntity, Segment, StationRole } from '../engine/types';
import { Icon } from './Icons';

export interface DocState {
  segments: Segment[];
  resolved: Map<string, ResolvedEntity>;
  /** Entities created by the last change (for announcements). */
  created: string[];
}

/** What sits directly before and after a logical caret position: a character, 'tag' or null. */
function charsAround(segments: Segment[], caret: number): { before: string | null; after: string | null } {
  let pos = 0;
  let before: string | null = null;
  let after: string | null = null;
  for (const s of segments) {
    const len = s.type === 'text' ? s.text.length : 1;
    const at = (i: number) => (s.type === 'text' ? s.text.charAt(i) : 'tag');
    if (caret - 1 >= pos && caret - 1 < pos + len) before = at(caret - 1 - pos);
    if (caret >= pos && caret < pos + len) after = at(caret - pos);
    pos += len;
  }
  return { before, after };
}

export interface EditorHandle {
  focus(): void;
  focusAfter(id: string): void;
  /** Appends text at the end and recognises everything in it. */
  append(text: string): void;
  reset(): void;
  /** Simulates typing, character by character. */
  play(text: string): Promise<void>;
  /** Sends the current text (same as pressing Enter). */
  submit(): void;
  updateEntity(id: string, patch: Partial<Omit<Entity, 'id'>>): void;
  /** Turns a tag back into plain text and stops recognising that spelling. */
  unwrapEntity(id: string): void;
  removeEntity(id: string): void;
  tagElement(id: string): HTMLElement | null;
}

interface Props {
  labelledBy: string;
  describedBy?: string;
  placeholder: string;
  /** Stations near the user; offered first after "von ". */
  nearby: NearbyStation[];
  onChange(doc: DocState): void;
  onFocus?(): void;
  /** Role for a lone station without direction word, derived from the assistant's last question. */
  roleHint?: StationRole;
  onOpenTag(id: string, anchor: HTMLElement): void;
  /** Enter or `submit()`: receives the fully recognised document. */
  onSubmit(doc: DocState): void;
}

interface CompletionState {
  result: CompletionResult;
  active: number;
  /** Ghost text position relative to the editor wrapper. */
  ghost: { left: number; top: number; height: number } | null;
  nextChar: string;
  /** The user moved through the list with the arrow keys. */
  navigated: boolean;
}

const IDLE_MS = 900;
const MENU_ID = 'completion-menu';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const Editor = forwardRef<EditorHandle, Props>(function Editor(
  { labelledBy, describedBy, placeholder, nearby, roleHint, onChange, onFocus, onOpenTag, onSubmit },
  ref,
) {
  const nearbyRef = useRef(nearby);
  nearbyRef.current = nearby;
  const hintRef = useRef(roleHint);
  hintRef.current = roleHint;
  const lastDoc = useRef<DocState>({ segments: [], resolved: new Map(), created: [] });
  const wrapRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const entities = useRef(new Map<string, Entity>());
  const ignored = useRef(new Set<string>());
  const fresh = useRef(new Set<string>());
  const idleTimer = useRef<number>(0);
  const composing = useRef(false);
  const playToken = useRef(0);
  const dismissedAt = useRef<string | null>(null);
  const [completion, setCompletion] = useState<CompletionState | null>(null);
  const [empty, setEmpty] = useState(true);

  const callbacks = useRef({ onChange, onFocus, onOpenTag, onSubmit });
  callbacks.current = { onChange, onFocus, onOpenTag, onSubmit };

  const stationIdsInUse = () =>
    new Set([...entities.current.values()].flatMap((e) => (e.value.kind === 'station' ? [e.value.stationId] : [])));

  const updateCompletion = useCallback(() => {
    const root = rootRef.current!;
    const sel = window.getSelection();
    if (!sel || !sel.isCollapsed || document.activeElement !== root) return setCompletion(null);
    const node = sel.anchorNode;
    if (!node || node.nodeType !== Node.TEXT_NODE || node.parentNode !== root) return setCompletion(null);
    const data = (node as Text).data;
    const before = data.slice(0, sel.anchorOffset);
    const after = data.slice(sel.anchorOffset);
    if (dismissedAt.current === before) return setCompletion(null);
    dismissedAt.current = null;
    const result = complete(before, after, { exclude: stationIdsInUse(), nearby: nearbyRef.current });
    if (!result) return setCompletion(null);
    const rect = caretRect();
    const wrap = wrapRef.current!.getBoundingClientRect();
    setCompletion((prev) => ({
      result,
      active: prev && prev.result.fragment === result.fragment && prev.active < result.items.length ? prev.active : 0,
      navigated: !!prev && prev.navigated && prev.result.fragment === result.fragment,
      ghost: rect ? { left: rect.left - wrap.left, top: rect.top - wrap.top, height: rect.height } : null,
      nextChar: after.charAt(0),
    }));
  }, []);

  /** Writes a segment list into the editor (re-render or in-place sync) and notifies the parent. */
  const commit = useCallback(
    (segments: Segment[], caret: number | null, rerender: boolean, created: string[] = []) => {
      const root = rootRef.current!;
      const ids = new Set(segments.flatMap((s) => (s.type === 'entity' ? [s.id] : [])));
      for (const id of [...entities.current.keys()]) if (!ids.has(id)) entities.current.delete(id);
      const resolved = resolveRoles(segments, entities.current, hintRef.current);
      if (rerender) {
        renderSegments(root, segments, resolved, fresh.current);
        if (caret !== null && document.activeElement === root) setCaret(root, caret);
      } else syncTags(root, resolved);
      setEmpty(segments.length === 0 || (segments.length === 1 && segments[0].type === 'text' && segments[0].text.trim() === ''));
      lastDoc.current = { segments, resolved, created };
      callbacks.current.onChange(lastDoc.current);
      updateCompletion();
    },
    [updateCompletion],
  );

  const process = useCallback(
    (mode: RecognizeMode) => {
      const root = rootRef.current!;
      const segments = readSegments(root);
      const caret = document.activeElement === root ? getCaret(root) : null;
      const res = recognize(segments, caret, mode, ignored.current, entities.current);
      for (const e of res.created) {
        entities.current.set(e.id, e);
        fresh.current.add(e.id);
      }
      const rerender = res.created.length > 0 || res.unwrapped > 0 || !isNormalized(root);
      commit(res.segments, rerender ? res.caret : caret, rerender, res.created.map((e) => e.id));
      return res.created.length;
    },
    [commit],
  );

  const scheduleIdle = useCallback(() => {
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => process('idle'), IDLE_MS);
  }, [process]);

  const acceptCompletion = useCallback(
    (index: number) => {
      if (!completion) return;
      const item = completion.result.items[index];
      if (!item) return;
      const root = rootRef.current!;
      const caret = getCaret(root);
      if (caret === null) return;
      const from = caret - completion.result.fragment.length;
      const segments = readSegments(root);
      const needsSpace = !/^\s/.test(completion.nextChar);
      let insert: Segment[];
      const created: string[] = [];
      if (item.kind === 'station' && item.station) {
        const entity: Entity = { id: newEntityId(), value: { kind: 'station', stationId: item.station.id }, source: item.text };
        entities.current.set(entity.id, entity);
        fresh.current.add(entity.id);
        created.push(entity.id);
        insert = [{ type: 'entity', id: entity.id }, ...(needsSpace ? [{ type: 'text', text: ' ' } as Segment] : [])];
      } else {
        insert = [{ type: 'text', text: item.text + (needsSpace ? ' ' : '') }];
      }
      const next = replaceRange(segments, from, caret, insert);
      const newCaret = from + (item.kind === 'station' ? 1 : item.text.length) + 1;
      const res = recognize(next, newCaret, 'normal', ignored.current, entities.current);
      for (const e of res.created) {
        entities.current.set(e.id, e);
        fresh.current.add(e.id);
        created.push(e.id);
      }
      setCompletion(null);
      commit(res.segments, res.caret, true, created);
      scheduleIdle();
    },
    [completion, commit, scheduleIdle],
  );

  // ---------------------------------------------------------------- events

  const onInput = () => {
    if (composing.current) return;
    process('normal');
    scheduleIdle();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.isTrusted) playToken.current++; // user takes over from the demo
    const items = completion?.result.items ?? [];
    if (completion && items.length) {
      if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault();
        acceptCompletion(completion.active);
        return;
      }
      if (items.length > 1 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        setCompletion({ ...completion, navigated: true, active: (completion.active + delta + items.length) % items.length });
        return;
      }
      // Enter sends the message; it only picks a suggestion the user has moved to with the arrow keys.
      if (e.key === 'Enter' && completion.navigated) {
        e.preventDefault();
        acceptCompletion(completion.active);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        const sel = window.getSelection();
        const node = sel?.anchorNode;
        dismissedAt.current = node && node.nodeType === Node.TEXT_NODE ? (node as Text).data.slice(0, sel!.anchorOffset) : null;
        setCompletion(null);
        return;
      }
    }
    // Tab without a suggestion confirms what was just typed ("18:00" → tag) and keeps the caret in the input.
    // If nothing new is recognised, Tab moves focus on as usual (keyboard navigation).
    if (e.key === 'Tab' && !e.shiftKey) {
      window.clearTimeout(idleTimer.current);
      const created = process('force');
      const root = rootRef.current!;
      const caret = getCaret(root);
      const segments = readSegments(root);
      const around = caret === null ? null : charsAround(segments, caret);
      if (created > 0 || around?.before === 'tag') {
        e.preventDefault();
        // Continue typing after the tag: step over the following space or add one.
        if (caret !== null && around?.before === 'tag') {
          if (around.after === ' ') setCaret(root, caret + 1);
          else commit(replaceRange(segments, caret, caret, [{ type: 'text', text: ' ' }]), caret + 1, true);
        }
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      process('force');
      callbacks.current.onSubmit(lastDoc.current);
    }
  };

  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain').replace(/\s+/g, ' ');
    document.execCommand('insertText', false, text);
    process('idle');
  };

  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement).closest<HTMLElement>('[data-entity-id]');
    if (tag) {
      e.preventDefault();
      callbacks.current.onOpenTag(tag.dataset.entityId!, tag);
      return;
    }
    updateCompletion();
  };

  // Keyboard users: Enter/Space on a focused tag button opens the picker.
  const onKeyDownCapture = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement).closest?.<HTMLElement>('[data-entity-id]');
    if (tag && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      e.stopPropagation();
      callbacks.current.onOpenTag(tag.dataset.entityId!, tag);
    }
  };

  useEffect(() => {
    const onSelection = () => {
      if (document.activeElement === rootRef.current) updateCompletion();
    };
    document.addEventListener('selectionchange', onSelection);
    return () => document.removeEventListener('selectionchange', onSelection);
  }, [updateCompletion]);

  useEffect(() => () => window.clearTimeout(idleTimer.current), []);

  // ---------------------------------------------------------------- imperative API

  useImperativeHandle(
    ref,
    (): EditorHandle => {
      const root = () => rootRef.current!;
      const placeCaretAtEnd = () => {
        root().focus();
        setCaret(root(), docLength(readSegments(root())));
      };
      return {
        focus: placeCaretAtEnd,
        focusAfter(id) {
          const segments = readSegments(root());
          let pos = 0;
          for (const s of segments) {
            pos += s.type === 'text' ? s.text.length : 1;
            if (s.type === 'entity' && s.id === id) break;
          }
          root().focus();
          setCaret(root(), pos);
        },
        append(text) {
          const segments = readSegments(root());
          const last = segments[segments.length - 1];
          const lastText = last?.type === 'text' ? last.text : '';
          const sep = segments.length === 0 || /\s$/.test(lastText) ? '' : ' ';
          const next = mergeText([...segments, { type: 'text', text: sep + text }]);
          const wantsInput = /\s$/.test(text);
          const res = recognize(next, null, wantsInput ? 'normal' : 'force', ignored.current, entities.current);
          for (const e of res.created) {
            entities.current.set(e.id, e);
            fresh.current.add(e.id);
          }
          root().focus();
          commit(res.segments, docLength(res.segments), true, res.created.map((e) => e.id));
          setCaret(root(), docLength(res.segments));
          updateCompletion();
        },
        reset() {
          playToken.current++;
          window.clearTimeout(idleTimer.current);
          entities.current.clear();
          ignored.current.clear();
          dismissedAt.current = null;
          commit([], null, true);
          setCompletion(null);
        },
        async play(text) {
          this.reset();
          const token = ++playToken.current;
          placeCaretAtEnd();
          await sleep(250);
          for (const char of text) {
            if (token !== playToken.current) return;
            if (document.activeElement !== root()) placeCaretAtEnd();
            document.execCommand('insertText', false, char);
            await sleep(char === ' ' ? 70 : 28 + Math.random() * 40);
          }
          if (token !== playToken.current) return;
          // The last word ("Berlin") has no space after it, so typing alone would only tag it after
          // IDLE_MS. The demo knows the text is complete: tag it right away, in the typing rhythm.
          await sleep(90);
          if (token !== playToken.current) return;
          window.clearTimeout(idleTimer.current);
          process('force');
        },
        submit() {
          process('force');
          callbacks.current.onSubmit(lastDoc.current);
        },
        updateEntity(id, patch) {
          const entity = entities.current.get(id);
          if (!entity) return;
          entities.current.set(id, { ...entity, ...patch });
          commit(readSegments(root()), null, false);
        },
        unwrapEntity(id) {
          const entity = entities.current.get(id);
          if (!entity) return;
          ignored.current.add(entity.source.toLowerCase());
          const segments = readSegments(root()).map<Segment>((s) =>
            s.type === 'entity' && s.id === id ? { type: 'text', text: entity.source } : s,
          );
          commit(mergeText(segments), null, true);
        },
        removeEntity(id) {
          const segments = readSegments(root()).filter((s) => !(s.type === 'entity' && s.id === id));
          // collapse the double space the removed tag leaves behind
          const merged = mergeText(segments).map((s) => (s.type === 'text' ? { ...s, text: s.text.replace(/ {2,}/g, ' ') } : s));
          commit(merged, null, true);
        },
        tagElement(id) {
          return root().querySelector<HTMLElement>(`[data-entity-id="${CSS.escape(id)}"]`);
        },
      };
    },
    [commit, process, updateCompletion],
  );

  // ---------------------------------------------------------------- render

  const items = completion?.result.items ?? [];
  const activeItem = items[completion?.active ?? 0];
  const ghost = completion ? ghostSuffix(completion.result.fragment, activeItem) : '';
  const showMenu = items.length > 0 && items[0].kind === 'station';

  return (
    <div className="editor" ref={wrapRef}>
      <div
        ref={rootRef}
        className="editor__input"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="false"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-placeholder={placeholder}
        aria-autocomplete="list"
        // No aria-expanded: it is not allowed on a textbox (axe, 2026-12-19). The open list is still
        // announced through aria-controls and aria-activedescendant.
        aria-controls={showMenu ? MENU_ID : undefined}
        aria-activedescendant={showMenu && activeItem ? `completion-${activeItem.key}` : undefined}
        data-empty={empty || undefined}
        data-placeholder={placeholder}
        spellCheck={false}
        onInput={onInput}
        onKeyDown={onKeyDown}
        onKeyDownCapture={onKeyDownCapture}
        onPaste={onPaste}
        onClick={onClick}
        onFocus={() => callbacks.current.onFocus?.()}
        onBlur={() => {
          window.clearTimeout(idleTimer.current);
          // Delay so that a click into the completion menu still sees the caret.
          window.setTimeout(() => {
            if (document.activeElement !== rootRef.current) {
              setCompletion(null);
              process('force');
            }
          }, 120);
        }}
        onCompositionStart={() => (composing.current = true)}
        onCompositionEnd={() => {
          composing.current = false;
          onInput();
        }}
      />

      {ghost && completion?.ghost && (
        <span
          className="editor__ghost"
          aria-hidden="true"
          style={{ left: completion.ghost.left, top: completion.ghost.top, lineHeight: `${completion.ghost.height}px` }}
        >
          {ghost}
          <kbd className="kbd">
            Tab <span aria-hidden="true">⇥</span>
          </kbd>
        </span>
      )}

      {showMenu && (
        <ul className="completion" id={MENU_ID} role="listbox" aria-label={L('Vorschläge für Bahnhöfe', 'Station suggestions')}>
          {items.map((item, i) => (
            <li
              key={item.key}
              id={`completion-${item.key}`}
              role="option"
              aria-selected={i === completion!.active}
              className="completion__item"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => acceptCompletion(i)}
              onMouseEnter={() => setCompletion((c) => (c ? { ...c, active: i } : c))}
            >
              <Icon name={item.station?.type === 'city' ? 'pin' : 'train'} />
              <span className="completion__label">{highlight(item.text, completion!.result.fragment)}</span>
              <span className="completion__meta">{item.meta}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});

function highlight(text: string, fragment: string) {
  if (!fragment || !text.toLowerCase().startsWith(fragment.toLowerCase())) return text;
  return (
    <>
      <strong>{text.slice(0, fragment.length)}</strong>
      {text.slice(fragment.length)}
    </>
  );
}
