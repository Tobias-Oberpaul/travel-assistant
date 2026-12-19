import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AssistantMessage, UserMessage } from './components/ChatMessage';
import { Editor, type DocState, type EditorHandle } from './components/Editor';
import { AgentAvatar } from './components/AgentAvatar';
import { ExampleStack } from './components/ExampleStack';
import { Logo3D } from './components/Logo3D';
import { Icon } from './components/Icons';
import { TagPicker } from './components/TagPicker';
import { LangSwitch } from './components/LangSwitch';
import { ThemeButton } from './components/ThemeButton';
import { TripSidebar } from './components/TripSidebar';
import { TravellersDialog } from './components/TravellersDialog';
import { TripBar, type EmptySlot, type TripBarTarget } from './components/TripBar';
import { STATION_BY_ID } from './data/stations';
import { ATTRIBUTION_URL, getVersion, retryFailed, subscribe } from './data/transitous';
import { type Chip, type LocationStatus } from './engine/assistant';
import { parseMessage } from './engine/conversation';
import { formatKm } from './engine/geo';
import { mergeText, newEntityId } from './engine/recognize';
import { labelFor, titleFor } from './engine/presentation';
import { deriveThread, type StoredMessage, type StoredUserMessage } from './engine/thread';
import { travellersMessage } from './engine/travellers';
import { buildTrip } from './engine/trip';
import type { Entity, EntityValue, ResolvedEntity, Segment, StationRole, TimeRole } from './engine/types';
import { correctStations } from './dictation/correct';
import { useDictation } from './dictation/useDictation';
import { useLocation } from './hooks/useLocation';
import { useTheme } from './store/theme';
import { getLang, L, useLang } from './i18n/lang';
import { isSidebarShortcut, loadSidebarCollapsed, saveSidebarCollapsed } from './store/sidebar';
import { byRecent, chatTitle, createChat, hasConversation as chatStarted, loadChats, newMessageId as nextId, saveChats, withoutEmpty, type Chat } from './store/chats';

const REPO_URL = 'https://github.com/Tobias-Oberpaul/travel-assistant';


/**
 * Typing phase of a new reply: the orb glides over first (`--orb-glide` in styles.css, 550 ms; the dots
 * appear 100 ms before it settles), then the dots show for about 650 ms.
 */
const TYPING_MS = 1100;

/** Below this width the trips panel is a drawer (same breakpoint as in styles.css). */
const NARROW = '(max-width: 720px)';

/**
 * Which tag the picker edits: one in the composer, one in a sent message (also when opened from
 * the trip bar, which mirrors it), or an empty trip-bar value that has not been said yet.
 * `barKey` marks the trip-bar tag the picker was opened from.
 */
type PickerTarget =
  | { scope: 'composer'; id: string; anchor: HTMLElement; barKey?: undefined }
  | { scope: 'message'; messageId: string; id: string; anchor: HTMLElement; barKey?: string }
  | { scope: 'empty'; id: string; anchor: HTMLElement; barKey?: string; slot: EmptySlot; suggest: EntityValue; role?: TimeRole };

export function App() {
  const editor = useRef<EditorHandle>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  // All trips live in one store (saved in localStorage); the open one provides `messages`.
  const [store, setStore] = useState(loadChats);
  const { chats, activeId } = store;
  const activeRef = useRef(activeId);
  activeRef.current = activeId;
  const messages = (chats.find((c) => c.id === activeId) ?? chats[0]).messages;
  const updateChat = useCallback(
    (chatId: string, fn: (c: Chat) => Chat) =>
      setStore((s) => {
        let changed = false;
        const next = s.chats.map((c) => {
          if (c.id !== chatId) return c;
          const n = fn(c);
          changed ||= n !== c;
          return n;
        });
        return changed ? { ...s, chats: next } : s;
      }),
    [],
  );
  /** Changes the messages of the open trip. */
  const setMessages = useCallback(
    (fn: (list: StoredMessage[]) => StoredMessage[]) => updateChat(activeRef.current, (c) => ({ ...c, messages: fn(c.messages), updatedAt: Date.now() })),
    [updateChat],
  );
  useEffect(() => saveChats(store), [store]);
  const [doc, setDoc] = useState<DocState>({ segments: [], resolved: new Map(), created: [] });
  const docRef = useRef(doc);
  docRef.current = doc;
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [tooltip, setTooltip] = useState<{ entity: ResolvedEntity; left: number; top: number } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [playing, setPlaying] = useState(false);
  const [travellersOpen, setTravellersOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(loadSidebarCollapsed);
  // Narrow screens show the trips as a drawer, opened by the menu button in the header.
  const narrow = useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(NARROW);
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia(NARROW).matches,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { theme, toggle: toggleTheme } = useTheme();
  // The whole tool follows the language (texts, recognition, replies); reading it re-renders on a switch.
  const lang = useLang();
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = L('Bahnreise planen', 'Plan a train trip');
  }, [lang]);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    window.setTimeout(() => menuButton.current?.focus());
  }, []);
  useEffect(() => saveSidebarCollapsed(sidebarCollapsed), [sidebarCollapsed]);
  const sidebarShown = useRef(false); // the shortcut only works while the panel is there
  const [titleHover, setTitleHover] = useState(false); // the title next to the logo makes it spin too
  const infoRef = useRef<HTMLElement>(null);
  // Click outside closes the sources popup.
  useEffect(() => {
    if (!infoOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!infoRef.current?.contains(e.target as Node)) setInfoOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [infoOpen]);
  // Ending a dictation sends it right away, like a voice message: the transcript goes through the
  // composer (same recognition as typed text, together with anything already typed) and is sent.
  const dictation = useDictation((text) => {
    editor.current?.append(correctStations(text));
    editor.current?.submit();
  });

  // The Whisper model (about 30 MB, more with WebGPU) comes from Hugging Face, so it is downloaded only
  // when someone dictates (useDictation loads it while they speak). An idle preload of the download
  // made every visit fetch it (Lighthouse, 2026-12-19: 18 to 32 MB per first visit) and contacted
  // Hugging Face without any action of the user. Once it is in the browser, later visits prepare it
  // on idle from the browser's cache, so dictating is quick again without any request.
  const { preload, supported: dictationSupported } = dictation;
  useEffect(() => {
    if (!dictationSupported) return;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1500));
    idle(() => preload());
  }, [preload, dictationSupported]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Ctrl+Shift+S (⌃⇧S on a Mac) folds the trips panel in and out.
      if (sidebarShown.current && isSidebarShortcut(e)) {
        e.preventDefault();
        setSidebarCollapsed((c) => !c);
      } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        dictation.toggle();
      } else if (e.key === 'Escape' && dictation.status === 'recording') dictation.cancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dictation]);

  const positionSource = location.status === 'gps' || location.status === 'simulated' ? location.status : null;
  // Before the location has been asked for, a start question waits for it.
  const status: LocationStatus = location.status === 'idle' ? 'locating' : location.status;
  // Timetable answers arrive asynchronously; a new version re-derives the replies that wait for them.
  const planVersion = useSyncExternalStore(subscribe, getVersion);
  const thread = useMemo(
    () => deriveThread(messages, location.position, positionSource, status),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages, location.position, positionSource, status, planVersion, lang],
  );
  const { facts } = thread;
  const trip = useMemo(
    () => buildTrip(facts, location.position, positionSource),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [facts, location.position, positionSource, planVersion, lang],
  );

  const lastAssistant = [...thread.items].reverse().find((m) => m.role === 'assistant');
  // Only the latest result shows its connections; earlier results collapse to their text.
  const lastResult = [...thread.items].reverse().find((m) => m.role === 'assistant' && m.reply.topic === 'ready');
  const topic = lastAssistant && 'reply' in lastAssistant ? lastAssistant.reply.topic : undefined;
  // A lone station ("Weilheim") answers the question that was just asked.
  const roleHint: StationRole | undefined =
    topic === 'start' ? 'start' : topic === 'ziel' ? 'ziel' : facts.ziel && !facts.start ? 'start' : facts.start && !facts.ziel ? 'ziel' : undefined;

  // Ask for the location only once a start is actually needed.
  useEffect(() => {
    if (facts.ziel && !facts.start) location.request();
  }, [facts.ziel, facts.start, location]);

  // Keep the newest message in view, but not when connections were added to a list in place.
  const count = messages.length;
  const keepScroll = useRef(false);
  const chatInner = useRef<HTMLDivElement>(null);
  // A layout effect: opening a trip must not paint one frame at the top before jumping to the end.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (keepScroll.current) {
      keepScroll.current = false;
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduced || jumpToEnd.current ? 'auto' : 'smooth' });
    jumpToEnd.current = false;
  }, [count, messages]);

  /** Adds the user message and, after a short typing phase, the (derived) reply. */
  const send = useCallback(
    (segments: Segment[], entities: Entity[]) => {
      if (!segments.some((s) => s.type === 'entity' || s.text.trim())) return;
      const user: StoredUserMessage = { id: nextId(), role: 'user', segments, entities: new Map(entities.map((e) => [e.id, e])), hint: roleHint, lang: getLang() };
      const botId = nextId();
      const chatId = activeRef.current; // the user may open another trip while the reply is typing
      setMessages((list) => [...list, user, { id: botId, role: 'assistant', typing: true }]);
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.setTimeout(
        () => updateChat(chatId, (c) => ({ ...c, messages: c.messages.map((m) => (m.id === botId && m.role === 'assistant' ? { ...m, typing: false } : m)) })),
        reduced ? 0 : TYPING_MS,
      );
    },
    [roleHint, setMessages, updateChat],
  );

  const onSubmit = useCallback(
    (d: DocState) => {
      // Keep only the entity data; roles are resolved again when the thread is derived.
      const entities = d.segments.flatMap((s) => {
        const r = s.type === 'entity' ? d.resolved.get(s.id) : undefined;
        return r ? [{ id: r.id, value: r.value, source: r.source, roleOverride: r.roleOverride }] : [];
      });
      send(d.segments, entities);
      setPicker(null);
      setTooltip(null); // the hovered composer tag disappears with the reset
      editor.current?.reset();
      editor.current?.focus();
    },
    [send],
  );

  // ------------------------------------------------------------ trips

  const jumpToEnd = useRef(false);
  // The messages a trip had when it was opened (or the page loaded) appear at once; only messages
  // added afterwards fly in. Fixed per message: a class toggled after a delay restarted the entry
  // animation of the whole history, which moved every message under the resting orb.
  const shownAtOpen = useRef<{ chatId: string; ids: Set<string> }>({ chatId: '', ids: new Set() });
  if (shownAtOpen.current.chatId !== activeId) shownAtOpen.current = { chatId: activeId, ids: new Set(messages.map((m) => m.id)) };
  /** Whatever belongs to the trip that was open is dropped when another one opens. */
  const enterTrip = () => {
    editor.current?.reset();
    setPicker(null);
    setTooltip(null);
    setPlaying(false);
    jumpToEnd.current = true;
    editor.current?.focus();
  };

  /** A new trip (the start screen). An open trip that was never started is already that. */
  const newTrip = () => {
    const open = chats.find((c) => c.id === activeId);
    if (open && !chatStarted(open)) return editor.current?.focus();
    const fresh = createChat();
    setStore((s) => ({ chats: [fresh, ...s.chats], activeId: fresh.id }));
    enterTrip();
  };

  const openTrip = (id: string) => {
    if (id === activeId) return;
    setStore((s) => ({ chats: withoutEmpty(s.chats, id), activeId: id }));
    enterTrip();
  };

  const renameTrip = (id: string, title: string) => updateChat(id, (c) => (c.title === (title.trim() || undefined) ? c : { ...c, title: title.trim() || undefined }));

  const deleteTrip = (id: string) => {
    setStore((s) => {
      const rest = s.chats.filter((c) => c.id !== id);
      if (id !== s.activeId) return { ...s, chats: rest };
      const next = byRecent(rest)[0] ?? createChat();
      return { chats: rest.length ? rest : [next], activeId: next.id };
    });
    if (id === activeId) enterTrip();
  };

  // The trip's automatic name: its stations.
  const nameOf = (id?: string) => (id ? STATION_BY_ID.get(id)?.name : undefined);
  const autoTitle =
    facts.start && facts.ziel ? `${nameOf(facts.start)} → ${nameOf(facts.ziel)}` : facts.ziel ? `Nach ${nameOf(facts.ziel)}` : facts.start ? `Ab ${nameOf(facts.start)}` : undefined;
  useEffect(() => {
    if (autoTitle) updateChat(activeId, (c) => (c.autoTitle === autoTitle ? c : { ...c, autoTitle }));
  }, [autoTitle, activeId, updateChat]);

  /** Starting point of an empty picker: nearby station, current day, best-offer time. */
  const suggestFor = (slot: EmptySlot): EntityValue =>
    slot === 'start'
      ? { kind: 'station', stationId: trip.nearby[0]?.station.id ?? 'munchen-hbf' }
      : slot === 'ziel'
        ? { kind: 'station', stationId: 'berlin-hbf' }
        : slot === 'date'
          ? { kind: 'date', iso: trip.date.iso }
          : { kind: 'time', minutes: trip.time?.minutes ?? 12 * 60 };

  const onChip = (chip: Chip, anchor?: HTMLElement) => {
    const a = chip.action;
    if (a.type === 'pick' && anchor) {
      setTooltip(null);
      setPicker((p) =>
        p?.anchor === anchor ? null : { scope: 'empty', id: `pick-${a.slot}`, anchor, slot: a.slot, suggest: suggestFor(a.slot), role: a.role },
      );
    } else if (a.type === 'send') {
      const parsed = parseMessage(a.text, roleHint);
      send(parsed.segments, parsed.entities);
      editor.current?.focus();
    } else if (a.type === 'prompt') editor.current?.append(a.text);
    else if (a.type === 'locate') location.request(true);
    else if (a.type === 'travellers') setTravellersOpen(true);
    else if (a.type === 'retry') retryFailed();
    else if (a.type === 'more') {
      // Page the list of the latest reply to the next earlier/later connections; no message is sent.
      keepScroll.current = true;
      setMessages((list) => {
        const i = list.map((m) => m.role).lastIndexOf('assistant');
        return list.map((m, j) =>
          j === i && m.role === 'assistant'
            ? { ...m, more: { earlier: m.more?.earlier ?? 0, later: m.more?.later ?? 0, [a.dir]: (m.more?.[a.dir] ?? 0) + 1 } }
            : m,
        );
      });
    }
    else if (a.type === 'reset') newTrip();
  };

  /** Types an example into the composer so the tags appear; the user sends it with Enter. */
  const tryExample = async (text: string) => {
    setPlaying(true);
    await editor.current?.play(text);
    setPlaying(false);
  };

  // ------------------------------------------------------------ tags in sent messages

  const updateMessage = (messageId: string, fn: (m: StoredUserMessage) => StoredUserMessage) =>
    setMessages((list) => list.map((m) => (m.id === messageId && m.role === 'user' ? fn(m) : m)));

  const patchEntity = (messageId: string, id: string, patch: Partial<Entity>) =>
    updateMessage(messageId, (m) => {
      const entities = new Map(m.entities);
      const e = entities.get(id);
      if (e) entities.set(id, { ...e, ...patch });
      return { ...m, entities };
    });

  const replaceSegment = (messageId: string, id: string, by: (e: Entity) => Segment[]) =>
    updateMessage(messageId, (m) => {
      const e = m.entities.get(id);
      if (!e) return m;
      const segments = mergeText(m.segments.flatMap((s) => (s.type === 'entity' && s.id === id ? by(e) : [s]))).map((s) =>
        s.type === 'text' ? { ...s, text: s.text.replace(/ {2,}/g, ' ') } : s,
      );
      const entities = new Map(m.entities);
      entities.delete(id);
      return { ...m, segments, entities };
    });

  // ------------------------------------------------------------ picker (composer + messages)

  const onChange = useCallback((next: DocState) => {
    setDoc(next);
    const parts = next.created.map((id) => next.resolved.get(id)).filter((e): e is ResolvedEntity => !!e);
    if (parts.length) setAnnouncement(`${L('Erkannt', 'Recognised')}: ${parts.map((e) => `${titleFor(e)}: ${labelFor(e.value)}`).join(', ')}`);
  }, []);

  /** "mit meiner Familie" has no single value to pick: its tag opens the travellers dialog. */
  const isGroup = (e?: ResolvedEntity) => e?.value.kind === 'passengers' && e.value.style === 'group';

  const openComposerTag = useCallback((id: string, anchor: HTMLElement) => {
    setTooltip(null);
    if (isGroup(docRef.current.resolved.get(id))) return setTravellersOpen(true);
    setPicker((p) => (p?.id === id ? null : { scope: 'composer', id, anchor }));
  }, []);

  const openMessageTag = (messageId: string, id: string, anchor: HTMLElement) => {
    setTooltip(null);
    const item = thread.items.find((m) => m.id === messageId);
    if (item?.role === 'user' && isGroup(item.resolved.get(id))) return setTravellersOpen(true);
    setPicker((p) => (p?.id === id ? null : { scope: 'message', messageId, id, anchor }));
  };

  const openBarTag = (key: string, target: TripBarTarget, anchor: HTMLElement) => {
    setTooltip(null);
    if (target.type === 'travellers') return setTravellersOpen(true);
    if (picker?.barKey === key) return setPicker(null);
    if (target.type === 'source') {
      setPicker({ scope: 'message', messageId: target.ref.messageId, id: target.ref.entityId, anchor, barKey: key });
    } else {
      setPicker({ scope: 'empty', id: `empty-${target.slot}`, anchor, barKey: key, slot: target.slot, suggest: target.suggest });
    }
  };

  /** Choosing a value for an empty trip-bar slot says it in the chat: a short message with a tag. */
  const commitEmpty = (slot: EmptySlot, value: EntityValue, timeRole?: TimeRole) => {
    const role = slot === 'start' ? 'start' : slot === 'ziel' ? 'ziel' : slot === 'time' ? timeRole : undefined;
    const entity: Entity = { id: newEntityId(), value, source: labelFor(value), roleOverride: role };
    const prefix =
      slot === 'start'
        ? L('von ', 'from ')
        : slot === 'ziel'
          ? L('nach ', 'to ')
          : slot === 'date'
            ? L('am ', 'on ')
            : timeRole === 'ankunft'
              ? L('Ankunft um ', 'arriving at ')
              : L('um ', 'at ');
    send([{ type: 'text', text: prefix }, { type: 'entity', id: entity.id }], [entity]);
  };

  const closePicker = useCallback(() => {
    setPicker((p) => {
      if (p) {
        window.setTimeout(() =>
          p.scope === 'composer' ? editor.current?.focusAfter(p.id) : p.anchor.isConnected ? (p.anchor.matches('button') ? p.anchor : p.anchor.querySelector('button'))?.focus() : editor.current?.focus(),
        );
      }
      return null;
    });
  }, []);

  // Composer tags are re-rendered by the editor: follow the live element.
  useEffect(() => {
    if (picker?.scope !== 'composer') return;
    if (!doc.resolved.has(picker.id)) return setPicker(null);
    if (!picker.anchor.isConnected) {
      const el = editor.current?.tagElement(picker.id);
      if (el) setPicker({ ...picker, anchor: el });
    }
  }, [doc, picker]);

  const pickedEntity: ResolvedEntity | undefined = !picker
    ? undefined
    : picker.scope === 'composer'
      ? doc.resolved.get(picker.id)
      : picker.scope === 'empty'
        ? {
            id: picker.id,
            value: picker.suggest,
            source: '',
            role: picker.slot === 'start' ? 'start' : picker.slot === 'ziel' ? 'ziel' : picker.slot === 'time' ? (picker.role ?? 'abfahrt') : undefined,
            // From the trip bar the value is missing; from a chat chip it is a free choice.
            reason: [
              picker.barKey ? L('Noch nicht angegeben', 'Not given yet') : null,
              picker.slot === 'start' && trip.nearby.length ? L('Bahnhöfe in deiner Nähe zuerst', 'Stations near you first') : null,
            ]
              .filter(Boolean)
              .join(' · ') || undefined,
          }
        : thread.resolvedById.get(picker.messageId)?.get(picker.id);

  // A message tag opened from the trip bar may disappear (e.g. after "Entfernen" elsewhere).
  useEffect(() => {
    if (picker?.scope === 'message' && !pickedEntity) setPicker(null);
  }, [picker, pickedEntity]);

  const pickerActions = picker && {
    select(value: EntityValue) {
      if (pickedEntity) setAnnouncement(`${titleFor(pickedEntity)} ${L('geändert auf', 'changed to')} ${labelFor(value)}`);
      if (picker.scope === 'composer') editor.current?.updateEntity(picker.id, { value });
      else if (picker.scope === 'empty') commitEmpty(picker.slot, value, picker.role);
      else patchEntity(picker.messageId, picker.id, { value });
      closePicker();
    },
    role(role: StationRole | TimeRole) {
      if (picker.scope === 'composer') editor.current?.updateEntity(picker.id, { roleOverride: role });
      else if (picker.scope === 'message') patchEntity(picker.messageId, picker.id, { roleOverride: role });
    },
    unwrap:
      picker.scope === 'empty'
        ? undefined
        : () => {
            if (picker.scope === 'composer') editor.current?.unwrapEntity(picker.id);
            else replaceSegment(picker.messageId, picker.id, (e) => [{ type: 'text', text: e.source }]);
            setPicker(null);
            editor.current?.focus();
          },
    remove:
      picker.scope === 'empty'
        ? undefined
        : () => {
            if (picker.scope === 'composer') editor.current?.removeEntity(picker.id);
            else replaceSegment(picker.messageId, picker.id, () => []);
            setPicker(null);
            editor.current?.focus();
          },
  };

  const showTooltip = (target: EventTarget) => {
    const tag = (target as HTMLElement).closest?.<HTMLElement>('.editor [data-entity-id]');
    if (!tag || picker) return setTooltip(null);
    const entity = doc.resolved.get(tag.dataset.entityId!);
    if (!entity) return setTooltip(null);
    const r = tag.getBoundingClientRect();
    setTooltip({ entity, left: r.left + r.width / 2, top: r.top });
  };

  useEffect(() => editor.current?.focus(), []);

  // Trip tags sit in one row between title and "Neue Reise" while they fit; otherwise they move
  // below both and wrap. Measured from the tags' natural width, so the result does not flip-flop.
  const headerRef = useRef<HTMLElement>(null);
  const [headerStacked, setHeaderStacked] = useState(false);
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const measure = () => {
      const items = [...header.querySelectorAll<HTMLElement>('.tripbar li')];
      if (!items.length) return setHeaderStacked(false);
      const gap = 6;
      const needed = items.reduce((w, li) => w + li.offsetWidth, 0) + gap * (items.length - 1);
      const title = header.querySelector<HTMLElement>('.app__brand')!.offsetWidth;
      const action = header.querySelector<HTMLElement>('.app__actions')!.offsetWidth;
      const style = getComputedStyle(header);
      const free = header.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - title - action - 2 * 24;
      setHeaderStacked(needed > free);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(header);
    header.querySelectorAll('.tripbar li').forEach((li) => ro.observe(li));
    return () => ro.disconnect();
  });

  const hasConversation = messages.some((m) => m.role === 'user');
  // The preselected answer takes the focus only while the composer is empty and a keyboard is the
  // likely input (on touch devices the focus would close the on-screen keyboard).
  const composerEmpty = doc.segments.every((s) => s.type === 'text' && !s.text.trim());
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  // Only shown inside the sources panel, and only when a position is actually in use.
  const locationNote =
    location.status === 'gps'
      ? `${L('Standort per GPS', 'Location by GPS')} (±${formatKm((location.accuracy ?? 0) / 1000)})`
      : location.status === 'simulated'
        ? L('Simulierter Standort München', 'Simulated location Munich')
        : null;

  // A new trip that was not started yet (the start screen) is not listed and does not open the panel.
  const startedTrips = byRecent(chats.filter(chatStarted));
  // The panel is there as soon as one trip was started, so even a single trip can be reopened from a
  // new trip's start screen and deleted.
  const hasTrips = startedTrips.length > 0;
  sidebarShown.current = hasTrips && !narrow;
  // On a phone the menu is always there: it holds the trips (if any) and the settings.
  const drawerShown = narrow && drawerOpen;

  return (
    <div className="shell">
      <TripSidebar
        trips={startedTrips.map((c) => ({ id: c.id, title: chatTitle(c) }))}
        activeId={activeId}
        open={hasTrips}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((c) => !c)}
        drawer={narrow}
        drawerOpen={drawerShown}
        onCloseDrawer={closeDrawer}
        settings={
          <>
            <LangSwitch lang={lang} labelled />
            <ThemeButton theme={theme} onToggle={toggleTheme} labelled />
          </>
        }
        onSelect={(id) => {
          openTrip(id);
          // Back to the menu button, not the composer: on a phone that would pop up the keyboard.
          if (narrow) closeDrawer();
        }}
        onRename={renameTrip}
        onDelete={deleteTrip}
      />
    <div className={`app${hasConversation ? '' : ' app--start'}`} inert={drawerShown}>
      <footer className="info" ref={infoRef} onKeyDown={(e) => e.key === 'Escape' && infoOpen && (e.stopPropagation(), setInfoOpen(false))}>
        {infoOpen && (
          <div id="data-sources" className="info__popup" role="dialog" aria-label="Open Source">
            <h2 className="info__title">Open Source</h2>
            <ul>
              <li>
                {L('Quellcode', 'Source code')}:{' '}
                <a href={REPO_URL} target="_blank" rel="noreferrer">
                  GitHub
                </a>
              </li>
              <li>
                {L('Fahrplan', 'Timetable')}:{' '}
                <a href={ATTRIBUTION_URL} target="_blank" rel="noreferrer">
                  Transitous (Open Data)
                </a>
              </li>
              <li>
                {L('Bahnhöfe', 'Stations')}:{' '}
                <a href="https://github.com/trainline-eu/stations" target="_blank" rel="noreferrer">
                  Trainline (ODbL)
                </a>
              </li>
              <li>
                {L('Fotos', 'Photos')}:{' '}
                <a href="https://unsplash.com/photos/WJsGUDk-x74" target="_blank" rel="noreferrer">
                  Anastasiya Dalenka
                </a>
                ,{' '}
                <a href="https://unsplash.com/photos/Th2MisvdKr0" target="_blank" rel="noreferrer">
                  Leyre
                </a>
                ,{' '}
                <a href="https://unsplash.com/photos/zeM4eTle8GY" target="_blank" rel="noreferrer">
                  Roman Bürki
                </a>{' '}
                (Unsplash)
              </li>
              <li>
                <a href="../third-party-licenses.txt" target="_blank" rel="noreferrer">
                  {L('Lizenzen', 'Licenses')}
                </a>{' '}
                {L('der verwendeten Software', 'of the software used')}
              </li>
              {locationNote && <li>{locationNote}</li>}
            </ul>
          </div>
        )}
        <div className="info__row">
          <a className="info__button" href="../impressum.html">
            {L('Impressum', 'Imprint')}
          </a>
          <a className="info__button" href="../datenschutz.html">
            {L('Datenschutz', 'Privacy')}
          </a>
          <button
            type="button"
            className="info__button"
            aria-expanded={infoOpen}
            aria-controls="data-sources"
            onClick={() => setInfoOpen((v) => !v)}
          >
            Open Source
          </button>
        </div>
      </footer>
      <header ref={headerRef} className={`app__header${hasConversation ? ' app__header--trip' : ''}${headerStacked ? ' app__header--stacked' : ''}`}>
        <div className="app__brand">
        {narrow && (
          <button
            ref={menuButton}
            type="button"
            className="app__menu"
            aria-label={L('Menü öffnen', 'Open menu')}
            aria-expanded={drawerShown}
            aria-controls="trip-list"
            onClick={() => setDrawerOpen(true)}
          >
            <Icon name="menu" size={20} />
          </button>
        )}
        <h1>
          <Logo3D dark={theme === 'dark'} hovering={titleHover} loading={trip.offersStatus === 'loading' || dictation.status === 'loading-model' || dictation.status === 'transcribing'} />
          <button
            type="button"
            className="app__home"
            onClick={newTrip}
            onPointerEnter={() => setTitleHover(true)}
            onPointerLeave={() => setTitleHover(false)}
          >
            {L('Bahnreise planen', 'Plan a train trip')}
          </button>
        </h1>
        </div>
        {hasConversation && (
          <TripBar trip={trip} facts={facts} sources={thread.sources} openKey={picker?.barKey} onOpen={openBarTag} />
        )}
        <div className="app__actions">
          {!narrow && <LangSwitch lang={lang} />}
          {!narrow && <ThemeButton theme={theme} onToggle={toggleTheme} />}
          <button type="button" className="link-button app__new" onClick={newTrip} disabled={!hasConversation}>
            <Icon name="plus" size={16} /> {L('Neue Reise', 'New trip')}
          </button>
        </div>
      </header>

      <main className="chat" ref={scrollRef} aria-label={L('Unterhaltung', 'Conversation')}>
        <div className="chat__inner" ref={chatInner} role="log" aria-live="polite" aria-relevant="additions">
          {thread.items.map((m) =>
            // The greeting belongs to the centered start screen, not to the history.
            m.role === 'assistant' && m.reply.topic === 'welcome' ? null : m.role === 'user' ? (
              <UserMessage
                key={m.id}
                enter={!shownAtOpen.current.ids.has(m.id)}
                segments={m.segments}
                resolved={m.resolved}
                openId={picker?.scope === 'message' && picker.messageId === m.id ? picker.id : undefined}
                onOpenTag={(id, anchor) => openMessageTag(m.id, id, anchor)}
              />
            ) : (
              <AssistantMessage
                key={m.id}
                enter={!shownAtOpen.current.ids.has(m.id)}
                intro={m.intro}
                reply={m.reply}
                typing={m.typing}
                active={m === lastAssistant && !playing}
                superseded={m.reply.topic === 'ready' && m !== lastResult}
                onChip={onChip}
                focusPrimary={composerEmpty && finePointer}
                onFocusComposer={() => editor.current?.focus()}
              />
            ),
          )}
          {lastAssistant && lastAssistant.reply.topic !== 'welcome' && (
            <AgentAvatar key={activeId} container={chatInner} busy={!!lastAssistant.typing || !!lastAssistant.reply.pending} watch={`${activeId}:${thread.items.length}:${lastAssistant.id}`} />
          )}
        </div>
      </main>

      {/* Not a page footer: the place to write. On the start screen it is the page's main content
          (the chat, the main landmark otherwise, is hidden there). */}
      <div className="composer" role={hasConversation ? 'region' : 'main'} aria-label={L('Nachricht schreiben', 'Write a message')}>
        <div className="composer__inner">
          {!hasConversation && <h2 className="start__title">{L('Wohin möchtest du reisen?', 'Where would you like to go?')}</h2>}
          <div
            className="composer__field"
            onMouseOver={(e) => showTooltip(e.target)}
            onMouseLeave={() => setTooltip(null)}
            onFocus={(e) => showTooltip(e.target)}
            onBlur={() => setTooltip(null)}
          >
            <Editor
              ref={editor}
              labelledBy="composer-label"
              describedBy="composer-hint"
              placeholder={
                hasConversation
                  ? L('Antworten oder etwas ändern …', 'Reply or change something …')
                  : L('z. B. morgen um 9 von München nach Berlin', 'e.g. tomorrow at 9 from Munich to Berlin')
              }
              nearby={trip.nearby}
              roleHint={roleHint}
              onChange={onChange}
              onOpenTag={openComposerTag}
              onSubmit={onSubmit}
            />
            {dictation.supported && (
              <button
                type="button"
                className={`mic mic--${dictation.status}`}
                onClick={dictation.toggle}
                disabled={dictation.status === 'loading-model' || dictation.status === 'transcribing'}
                aria-label={
                  dictation.status === 'recording'
                    ? L('Diktat beenden und senden', 'Stop dictating and send')
                    : L('Diktieren (Strg+Umschalt+D)', 'Dictate (Ctrl+Shift+D)')
                }
                aria-pressed={dictation.status === 'recording'}
                style={{ '--level': dictation.level } as React.CSSProperties}
              >
                <Icon name={dictation.status === 'recording' ? 'stop' : 'mic'} size={18} />
                <span className="tip" aria-hidden="true">
                  {dictation.status === 'recording'
                    ? L('Beenden & senden', 'Stop & send')
                    : dictation.ready
                      ? L('Diktieren', 'Dictate')
                      : L('Diktieren · beim ersten Mal wird Whisper geladen', 'Dictate · Whisper loads the first time')} <kbd>⌃⇧D</kbd>
                </span>
              </button>
            )}
            <button type="button" className="send" onClick={() => editor.current?.submit()} aria-label={L('Nachricht senden (Enter)', 'Send message (Enter)')}>
              <Icon name="send" size={18} />
              <span className="tip tip--end" aria-hidden="true">
                {L('Senden', 'Send')} <kbd>↵</kbd>
              </span>
            </button>
          </div>
          <span id="composer-label" className="sr-only">
            {L('Nachricht an den Reiseassistenten', 'Message to the travel assistant')}
          </span>
          {dictation.status !== 'idle' && (
            <p className={`dictation dictation--${dictation.status}`} role="status">
              {dictation.status === 'recording' && (
                <>
                  <span className="dictation__dot" aria-hidden="true" /> {L('Aufnahme', 'Recording')} 0:{String(dictation.seconds).padStart(2, '0')} ·{' '}
                  {L('Stopp oder', 'Stop or')} <kbd className="kbd">⌃⇧D</kbd> {L('sendet', 'sends')}, <kbd className="kbd">Esc</kbd> {L('verwirft', 'discards')}
                </>
              )}
              {dictation.status === 'loading-model' &&
                `${L('Whisper wird beim ersten Mal geladen', 'Loading Whisper for the first time')}${dictation.progress != null ? ` (${Math.round(dictation.progress * 100)} %)` : ''} …`}
              {dictation.status === 'transcribing' && L('Whisper transkribiert lokal auf deinem Gerät …', 'Whisper is transcribing on your device …')}
              {dictation.status === 'error' && (
                <>
                  {L('Diktat fehlgeschlagen', 'Dictation failed')}: {dictation.error}{' '}
                  <button type="button" className="link-button" onClick={dictation.dismissError}>
                    OK
                  </button>
                </>
              )}
            </p>
          )}
          <span id="composer-hint" className="sr-only">
            {L('Enter sendet, Tab übernimmt den Vorschlag.', 'Enter sends, Tab accepts the suggestion.')}
          </span>
          {!hasConversation && <ExampleStack onPick={tryExample} />}

        </div>
      </div>

      {picker && pickedEntity && pickerActions && (
        <TagPicker
          key={picker.id}
          entity={pickedEntity}
          anchor={picker.anchor}
          empty={picker.scope === 'empty'}
          onSelect={pickerActions.select}
          onRole={pickerActions.role}
          onUnwrap={pickerActions.unwrap}
          onRemove={pickerActions.remove}
          onClose={closePicker}
        />
      )}

      {travellersOpen && (
        <TravellersDialog
          initial={facts.travellers}
          onClose={() => {
            setTravellersOpen(false);
            editor.current?.focus();
          }}
          onApply={(groups) => {
            const msg = travellersMessage(groups, newEntityId);
            send(msg.segments, msg.entities);
            setTravellersOpen(false);
            editor.current?.focus();
          }}
        />
      )}

      {tooltip && (
        <div className="tooltip" role="tooltip" style={{ left: tooltip.left, top: tooltip.top }}>
          <strong>{titleFor(tooltip.entity)}</strong>
          <span>{tooltip.entity.reason ?? L('Aus dem Text erkannt', 'Recognised from the text')}</span>
        </div>
      )}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
    </div>
  );
}
