// The user's trips (chats) and their storage in the browser's localStorage.
import { L } from '../i18n/lang';
import type { Entity } from '../engine/types';
import type { StoredAssistantMessage, StoredMessage, StoredUserMessage } from '../engine/thread';

export interface Chat {
  id: string;
  /** Name given by the user; empty means the automatic one. */
  title?: string;
  /** Name derived from the trip ("München Hbf → Berlin Hbf"). */
  autoTitle?: string;
  messages: StoredMessage[];
  /** Last change of the messages; the newest trip is listed first. */
  updatedAt: number;
}

export interface ChatStore {
  chats: Chat[];
  activeId: string;
}

const KEY = 'reiseplanung.chats.v1';

// Random ids, not a module counter: hot reload re-runs this module and would restart a counter
// while the chat state survives, which produced duplicate ids (doubled messages, stuck typing).
export const newMessageId = () => `m-${crypto.randomUUID()}`;

/** A trip without any user message: the start screen. */
export const createChat = (): Chat => ({
  id: `c-${crypto.randomUUID()}`,
  messages: [{ id: newMessageId(), role: 'assistant', typing: false }],
  updatedAt: Date.now(),
});

export const hasConversation = (chat: Chat) => chat.messages.some((m) => m.role === 'user');

export const chatTitle = (chat: Chat) => chat.title || chat.autoTitle || L('Neue Reise', 'New trip');

/** Newest first. */
export const byRecent = (chats: Chat[]) => [...chats].sort((a, b) => b.updatedAt - a.updatedAt);

/** Leaving the start screen of a trip that was never started removes it, like a draft. */
export const withoutEmpty = (chats: Chat[], keepId: string) => chats.filter((c) => c.id === keepId || hasConversation(c));

// ------------------------------------------------------------------ storage

// Entities of a message are a Map; the rest of a message is plain JSON.
type StoredUserJson = Omit<StoredUserMessage, 'entities'> & { entities: [string, Entity][] };
type MessageJson = StoredUserJson | StoredAssistantMessage;
type ChatJson = Omit<Chat, 'messages'> & { messages: MessageJson[] };

const toJson = (chat: Chat): ChatJson => ({
  ...chat,
  messages: chat.messages.map((m) => (m.role === 'user' ? { ...m, entities: [...m.entities] } : m)),
});

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function messageFromJson(v: unknown): StoredMessage | null {
  if (!isRecord(v) || typeof v.id !== 'string') return null;
  if (v.role === 'assistant') return { ...(v as unknown as StoredAssistantMessage), typing: false }; // a reply that was typing is done
  if (v.role === 'user' && Array.isArray(v.segments) && Array.isArray(v.entities)) {
    return { ...(v as unknown as StoredUserJson), entities: new Map(v.entities as [string, Entity][]) };
  }
  return null;
}

function chatFromJson(v: unknown): Chat | null {
  if (!isRecord(v) || typeof v.id !== 'string' || !Array.isArray(v.messages)) return null;
  const messages = v.messages.map(messageFromJson);
  if (messages.some((m) => !m)) return null;
  return {
    id: v.id,
    title: typeof v.title === 'string' ? v.title : undefined,
    autoTitle: typeof v.autoTitle === 'string' ? v.autoTitle : undefined,
    messages: messages as StoredMessage[],
    updatedAt: typeof v.updatedAt === 'number' ? v.updatedAt : 0,
  };
}

/**
 * Saved trips plus a fresh start screen as the active trip, unless the trip that was open when the
 * page closed is still there. Unreadable data is ignored (the app starts empty), never thrown.
 */
export function loadChats(): ChatStore {
  let saved: Chat[] = [];
  let activeId = '';
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (isRecord(raw) && Array.isArray(raw.chats)) {
      saved = raw.chats.map(chatFromJson).filter((c): c is Chat => !!c && hasConversation(c));
      activeId = typeof raw.activeId === 'string' ? raw.activeId : '';
    }
  } catch {
    saved = [];
  }
  if (saved.some((c) => c.id === activeId)) return { chats: saved, activeId };
  const fresh = createChat();
  return { chats: [fresh, ...saved], activeId: fresh.id };
}

/** Trips that were never started are not saved. Storage may be full or blocked: then nothing is saved. */
export function saveChats(store: ChatStore) {
  try {
    const chats = store.chats.filter(hasConversation).map(toJson);
    localStorage.setItem(KEY, JSON.stringify({ chats, activeId: store.activeId }));
  } catch {
    /* quota exceeded or storage disabled */
  }
}
