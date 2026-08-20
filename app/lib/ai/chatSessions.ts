import type { ChatConversationMessage } from './chat';

export const CHAT_SESSION_STORAGE_KEY = 'aesthetic_archive_chat_session_v2';
export const LEGACY_CHAT_SESSIONS_STORAGE_KEY = 'aesthetic_archive_chat_sessions_v1';

export type ChatSessions = Record<string, ChatConversationMessage[]>;

export interface ChatMessageTimelineEvent {
  type: 'message';
  wardrobeId: string;
  wardrobeName: string;
  message: ChatConversationMessage;
}

export interface WardrobeSwitchTimelineEvent {
  type: 'wardrobe-switch';
  wardrobeId: string;
  wardrobeName: string;
}

export type ChatTimelineEvent =
  | ChatMessageTimelineEvent
  | WardrobeSwitchTimelineEvent;

export interface ChatSessionState {
  version: 2;
  histories: ChatSessions;
  timeline: ChatTimelineEvent[];
}

const MAX_HISTORY_MESSAGES = 40;
const MAX_TIMELINE_EVENTS = 240;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const normalizeMessage = (value: unknown): ChatConversationMessage | undefined => {
  if (!isRecord(value) || value.uiOnly === true) return undefined;
  if (value.role !== 'user' && value.role !== 'assistant') return undefined;
  if (typeof value.content !== 'string') return undefined;
  const content = value.content.trim().slice(0, 8_000);
  return content ? { role: value.role, content } : undefined;
};

const normalizeHistories = (value: unknown): ChatSessions => {
  if (!isRecord(value)) return {};
  const histories: ChatSessions = {};
  for (const [wardrobeId, messages] of Object.entries(value)) {
    if (!wardrobeId.trim() || !Array.isArray(messages)) continue;
    const normalized = messages.flatMap((message) => {
      const result = normalizeMessage(message);
      return result ? [result] : [];
    }).slice(-MAX_HISTORY_MESSAGES);
    if (normalized.length > 0) histories[wardrobeId] = normalized;
  }
  return histories;
};

const normalizeTimeline = (value: unknown): ChatTimelineEvent[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((candidate): ChatTimelineEvent[] => {
    if (!isRecord(candidate)) return [];
    const wardrobeId = typeof candidate.wardrobeId === 'string'
      ? candidate.wardrobeId.trim()
      : '';
    const wardrobeName = typeof candidate.wardrobeName === 'string'
      ? candidate.wardrobeName.trim()
      : '';
    if (!wardrobeId || !wardrobeName) return [];
    if (candidate.type === 'wardrobe-switch') {
      return [{ type: 'wardrobe-switch', wardrobeId, wardrobeName }];
    }
    if (candidate.type === 'message') {
      const message = normalizeMessage(candidate.message);
      return message
        ? [{ type: 'message', wardrobeId, wardrobeName, message }]
        : [];
    }
    return [];
  }).slice(-MAX_TIMELINE_EVENTS);
};

export const createEmptyChatSession = (): ChatSessionState => ({
  version: 2,
  histories: {},
  timeline: [],
});

const migrateLegacyBuckets = (
  raw: string,
  wardrobeNames: Record<string, string>,
): ChatSessionState => {
  const parsed: unknown = JSON.parse(raw);
  const histories = normalizeHistories(parsed);
  const timeline = Object.entries(histories).flatMap(
    ([wardrobeId, messages]): ChatTimelineEvent[] => messages.map((message) => ({
      type: 'message',
      wardrobeId,
      wardrobeName: wardrobeNames[wardrobeId] ?? wardrobeId,
      message,
    })),
  ).slice(-MAX_TIMELINE_EVENTS);
  return { version: 2, histories, timeline };
};

export const parseChatSession = (
  raw: string | null,
  legacyRaw: string | null = null,
  wardrobeNames: Record<string, string> = {},
): ChatSessionState => {
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isRecord(parsed) && parsed.version === 2) {
        return {
          version: 2,
          histories: normalizeHistories(parsed.histories),
          timeline: normalizeTimeline(parsed.timeline),
        };
      }
      return migrateLegacyBuckets(raw, wardrobeNames);
    } catch {
      return createEmptyChatSession();
    }
  }
  if (legacyRaw) {
    try {
      return migrateLegacyBuckets(legacyRaw, wardrobeNames);
    } catch {
      return createEmptyChatSession();
    }
  }
  return createEmptyChatSession();
};

export const serializeChatSession = (session: ChatSessionState): string =>
  JSON.stringify(session);

export const getWardrobeHistory = (
  session: ChatSessionState,
  wardrobeId: string,
): ChatConversationMessage[] => [...(session.histories[wardrobeId] ?? [])];

export const appendChatMessage = (
  session: ChatSessionState,
  input: {
    wardrobeId: string;
    wardrobeName: string;
    message: ChatConversationMessage;
  },
): ChatSessionState => ({
  version: 2,
  histories: {
    ...session.histories,
    [input.wardrobeId]: [
      ...(session.histories[input.wardrobeId] ?? []),
      input.message,
    ].slice(-MAX_HISTORY_MESSAGES),
  },
  timeline: [
    ...session.timeline,
    {
      type: 'message',
      wardrobeId: input.wardrobeId,
      wardrobeName: input.wardrobeName,
      message: input.message,
    } as ChatMessageTimelineEvent,
  ].slice(-MAX_TIMELINE_EVENTS),
});

export const appendWardrobeSwitch = (
  session: ChatSessionState,
  input: { wardrobeId: string; wardrobeName: string },
): ChatSessionState => ({
  ...session,
  timeline: [
    ...session.timeline,
    { type: 'wardrobe-switch', ...input } as WardrobeSwitchTimelineEvent,
  ].slice(-MAX_TIMELINE_EVENTS),
});
