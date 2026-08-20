'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import type { ChatConversationMessage } from '../lib/ai/chat';
import {
  appendChatMessage,
  appendWardrobeSwitch,
  CHAT_SESSION_STORAGE_KEY,
  createEmptyChatSession,
  getWardrobeHistory,
  LEGACY_CHAT_SESSIONS_STORAGE_KEY,
  parseChatSession,
  serializeChatSession,
  type ChatSessionState,
} from '../lib/ai/chatSessions';
import {
  resolveWardrobeContext,
  type ContextManifest,
  type PublicArchiveRecord,
} from '../lib/wardrobe/context';
import { useWardrobe } from '../lib/wardrobe/WardrobeProvider';

interface ChatErrorState {
  wardrobeId: string;
  message: string;
}

interface ContextSummary {
  manifest: ContextManifest;
  ownedNames: string[];
  borrowedNames: string[];
  sharedNames: string[];
  savedReferenceNames: string[];
  retrievedReferenceNames: string[];
  isolatedWardrobeNames: string[];
}

const formatText = (text: string) => text.split('\n').map((line, index) => {
  if (!line.trim()) return <br key={`empty-${index}`} />;
  const parts = line.split(/(\*\*.*?\*\*)/g);
  return (
    <p key={`${line}-${index}`} className="mb-3 last:mb-0 leading-7">
      {parts.map((part, partIndex) => (
        part.startsWith('**') && part.endsWith('**')
          ? <strong key={partIndex} className="font-semibold text-neutral-950">{part.slice(2, -2)}</strong>
          : part
      ))}
    </p>
  );
});

const readErrorMessage = async (response: Response): Promise<string> => {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === 'object'
      && body !== null
      && 'message' in body
      && typeof body.message === 'string'
    ) return body.message;
  } catch {
    // The fallback below is enough for malformed upstream errors.
  }
  return 'AI 服务暂时不可用，请稍后重试。';
};

const readSseReply = async (
  response: Response,
  onChunk: (content: string) => void,
): Promise<string> => {
  if (!response.body) throw new Error('AI 服务没有返回内容，请稍后重试。');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let reply = '';

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const content = parsed.choices?.[0]?.delta?.content;
        if (!content) continue;
        reply += content;
        onChunk(reply);
      } catch {
        // A partial or non-message SSE event does not become chat history.
      }
    }
    if (done) break;
  }

  if (!reply.trim()) throw new Error('AI 没有返回有效内容，请重试。');
  return reply;
};

const ContextList = ({
  label,
  names,
  testId,
}: {
  label: string;
  names: string[];
  testId: string;
}) => (
  <div data-testid={testId} className="mt-5">
    <p className="text-[10px] tracking-[0.16em] text-neutral-500">{label}</p>
    <p className="mt-2 text-xs leading-5 text-neutral-600">
      {names.length > 0 ? names.join(' / ') : '本次没有'}
    </p>
  </div>
);

export default function ChatRoom() {
  const {
    currentWardrobeId,
    setCurrentWardrobeId,
    state,
    status,
  } = useWardrobe();
  const [archiveData, setArchiveData] = useState<PublicArchiveRecord[]>([]);
  const [session, setSession] = useState<ChatSessionState>(
    createEmptyChatSession,
  );
  const [sessionReady, setSessionReady] = useState(false);
  const [input, setInput] = useState('');
  const [loadingWardrobeId, setLoadingWardrobeId] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState('');
  const [error, setError] = useState<ChatErrorState | null>(null);
  const [contextByWardrobe, setContextByWardrobe] = useState<Record<string, ContextSummary>>({});
  const sessionRef = useRef<ChatSessionState>(createEmptyChatSession());
  const observedWardrobeId = useRef<string | null>(null);
  const activeRequest = useRef<{ wardrobeId: string; controller: AbortController } | null>(null);

  const storeSession = (next: ChatSessionState) => {
    sessionRef.current = next;
    setSession(next);
  };

  useEffect(() => {
    if (sessionReady || status !== 'ready' || !state) return;
    const wardrobeNames = Object.fromEntries(
      state.wardrobes.map((wardrobe) => [wardrobe.id, wardrobe.name]),
    );
    const restored = parseChatSession(
      sessionStorage.getItem(CHAT_SESSION_STORAGE_KEY),
      sessionStorage.getItem(LEGACY_CHAT_SESSIONS_STORAGE_KEY),
      wardrobeNames,
    );
    sessionRef.current = restored;
    setSession(restored);
    setSessionReady(true);
  }, [sessionReady, state, status]);

  useEffect(() => {
    if (!sessionReady) return;
    sessionStorage.setItem(
      CHAT_SESSION_STORAGE_KEY,
      serializeChatSession(session),
    );
  }, [session, sessionReady]);

  useEffect(() => {
    let cancelled = false;
    void fetch('/data/archive_data.json')
      .then((response) => response.ok ? response.json() : [])
      .then((data: unknown) => {
        if (!cancelled && Array.isArray(data)) {
          setArchiveData(data as PublicArchiveRecord[]);
        }
      })
      .catch(() => {
        if (!cancelled) setArchiveData([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!sessionReady || !currentWardrobeId || !state) return;
    const previousWardrobeId = observedWardrobeId.current;
    observedWardrobeId.current = currentWardrobeId;
    if (!previousWardrobeId || previousWardrobeId === currentWardrobeId) return;

    const request = activeRequest.current;
    if (request) {
      request.controller.abort();
      activeRequest.current = null;
      setLoadingWardrobeId(null);
      setStreamingText('');
    }
    const wardrobe = state.wardrobes.find(
      (candidate) => candidate.id === currentWardrobeId,
    );
    if (wardrobe) {
      storeSession(appendWardrobeSwitch(sessionRef.current, {
        wardrobeId: wardrobe.id,
        wardrobeName: wardrobe.name,
      }));
    }
    setError(null);
  }, [currentWardrobeId, sessionReady, state]);

  useEffect(() => () => activeRequest.current?.controller.abort(), []);

  const currentWardrobe = useMemo(() => (
    state?.wardrobes.find((wardrobe) => wardrobe.id === currentWardrobeId)
  ), [currentWardrobeId, state]);
  const currentContext = currentWardrobeId
    ? contextByWardrobe[currentWardrobeId]
    : undefined;
  const isLoading = loadingWardrobeId === currentWardrobeId;

  const requestAssistant = async (
    wardrobeId: string,
    conversation: ChatConversationMessage[],
  ) => {
    if (!state) return;
    const wardrobe = state.wardrobes.find(
      (candidate) => candidate.id === wardrobeId,
    );
    const lastUserMessage = [...conversation].reverse().find(
      (message) => message.role === 'user',
    );
    if (!wardrobe || !lastUserMessage) return;

    const resolved = resolveWardrobeContext(
      state,
      wardrobeId,
      lastUserMessage.content,
      archiveData,
    );
    const isolatedWardrobeNames = state.wardrobes.filter((candidate) => {
      if (candidate.id === wardrobeId) return false;
      const [wardrobeAId, wardrobeBId] = [wardrobeId, candidate.id].sort();
      const relation = state.wardrobeRelations.find((entry) => (
        entry.wardrobeAId === wardrobeAId
        && entry.wardrobeBId === wardrobeBId
      ));
      return relation?.mode !== 'connected';
    }).map((candidate) => candidate.name);
    setContextByWardrobe((current) => ({
      ...current,
      [wardrobeId]: {
        manifest: resolved.manifest,
        ownedNames: resolved.context.wearableItems
          .filter((item) => item.relation === 'owned')
          .map((item) => item.name),
        borrowedNames: resolved.context.wearableItems
          .filter((item) => item.relation === 'borrowed')
          .map((item) => `${item.name} · 来自 ${item.sourceWardrobeName} · 借用`),
        sharedNames: resolved.context.wearableItems
          .filter((item) => item.relation === 'shared')
          .map((item) => `${item.name} · 来自 ${item.sourceWardrobeName} · 一起用`),
        savedReferenceNames: resolved.context.referenceItems
          .filter((item) => item.referenceSource === 'saved')
          .map((item) => item.name),
        retrievedReferenceNames: resolved.context.referenceItems
          .filter((item) => item.referenceSource === 'retrieved')
          .map((item) => item.name),
        isolatedWardrobeNames,
      },
    }));

    const controller = new AbortController();
    activeRequest.current?.controller.abort();
    activeRequest.current = { wardrobeId, controller };
    setLoadingWardrobeId(wardrobeId);
    setStreamingText('');
    setError(null);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: conversation,
          wardrobeContext: resolved.context,
        }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(await readErrorMessage(response));
      const contentType = response.headers.get('Content-Type') ?? '';
      if (!contentType.includes('text/event-stream')) {
        throw new Error('AI 服务返回了无法识别的响应，请稍后重试。');
      }
      const reply = await readSseReply(response, (nextReply) => {
        if (activeRequest.current?.controller === controller) {
          setStreamingText(nextReply);
        }
      });
      storeSession(appendChatMessage(sessionRef.current, {
        wardrobeId,
        wardrobeName: wardrobe.name,
        message: { role: 'assistant', content: reply },
      }));
      setStreamingText('');
    } catch (requestError) {
      if (controller.signal.aborted) return;
      setStreamingText('');
      setError({
        wardrobeId,
        message: requestError instanceof Error
          ? requestError.message
          : '连接中断，请重试。',
      });
    } finally {
      if (activeRequest.current?.controller === controller) {
        activeRequest.current = null;
        setLoadingWardrobeId(null);
      }
    }
  };

  const sendMessage = () => {
    const content = input.trim();
    if (!content || !currentWardrobeId || !currentWardrobe || !state || isLoading) return;
    const nextSession = appendChatMessage(sessionRef.current, {
      wardrobeId: currentWardrobeId,
      wardrobeName: currentWardrobe.name,
      message: { role: 'user', content },
    });
    storeSession(nextSession);
    setInput('');
    void requestAssistant(
      currentWardrobeId,
      getWardrobeHistory(nextSession, currentWardrobeId),
    );
  };

  const retry = () => {
    if (!currentWardrobeId || isLoading) return;
    const conversation = getWardrobeHistory(
      sessionRef.current,
      currentWardrobeId,
    );
    if (conversation.at(-1)?.role !== 'user') return;
    void requestAssistant(currentWardrobeId, conversation);
  };

  const changeWardrobe = (wardrobeId: string) => {
    if (wardrobeId === currentWardrobeId) return;
    const request = activeRequest.current;
    if (request) {
      request.controller.abort();
      activeRequest.current = null;
      setLoadingWardrobeId(null);
      setStreamingText('');
    }
    setCurrentWardrobeId(wardrobeId);
  };

  if (status === 'loading') {
    return <div className="mx-auto max-w-6xl px-6 py-24 text-sm text-neutral-500">正在读取本地衣橱…</div>;
  }
  if (status !== 'ready' || !state || !currentWardrobeId || !currentWardrobe) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-24">
        <p className="font-serif text-3xl text-neutral-900">聊天暂时无法打开</p>
        <p className="mt-4 text-sm leading-7 text-neutral-600">请先回到私人衣橱检查本地数据。迁移失败时，这里不会把旧数据当成可编辑的新版衣橱。</p>
      </div>
    );
  }

  return (
    <div className="mx-auto grid min-h-[calc(100vh-65px)] max-w-7xl grid-cols-1 bg-[#f8f7f3] lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside className="border-b border-neutral-300 px-6 py-8 lg:border-b-0 lg:border-r lg:px-8 lg:py-10">
        <div data-testid="wang-xiaoli-identity">
          <p className="text-[10px] tracking-[0.24em] text-neutral-500">AI ASSISTANT</p>
          <h1 className="mt-2 font-serif text-4xl font-normal text-neutral-950">王小丽</h1>
          <p className="mt-1 text-sm text-neutral-500">你的衣橱助手</p>
        </div>

        <div className="mt-9 border-t border-neutral-300 pt-5">
          <p className="text-xs text-neutral-500">王小丽正在查看：</p>
          <select
            data-testid="chat-wardrobe-select"
            aria-label="王小丽正在查看的衣橱"
            value={currentWardrobeId}
            onChange={(event) => changeWardrobe(event.target.value)}
            className="mt-3 w-full border-b border-neutral-500 bg-transparent pb-2 font-serif text-2xl outline-none"
          >
            {state.wardrobes.map((wardrobe) => (
              <option key={wardrobe.id} value={wardrobe.id}>{wardrobe.name}</option>
            ))}
          </select>
          <p className="mt-3 text-xs leading-5 text-neutral-500">她还是同一个助手。这里换的是她这次可以查看的衣橱。</p>
        </div>

        <div data-testid="chat-context-summary" className="mt-10 border-t border-neutral-300 pt-5">
          <p className="text-[10px] tracking-[0.24em] text-neutral-500">CONTEXT USED</p>
          {currentContext ? (
            <>
              <p className="mt-3 text-xs leading-5 text-neutral-700">
                当前可用 {currentContext.manifest.selection.accessibleWearableTotal} 件，本次选取 {currentContext.manifest.selection.selectedWearableCount} 件。
              </p>
              <ContextList testId="chat-context-owned" label="她自己的衣服" names={currentContext.ownedNames} />
              <ContextList testId="chat-context-borrowed" label="借来的" names={currentContext.borrowedNames} />
              <ContextList testId="chat-context-shared" label="一起用的" names={currentContext.sharedNames} />
              <ContextList testId="chat-context-saved-references" label="已保存的参考" names={currentContext.savedReferenceNames} />
              <ContextList testId="chat-context-retrieved-references" label="本次检索参考" names={currentContext.retrievedReferenceNames} />
              <ContextList testId="chat-context-isolated" label="已隔离的其他衣橱" names={currentContext.isolatedWardrobeNames} />
            </>
          ) : (
            <p className="mt-3 text-xs leading-5 text-neutral-500">提问后，这里会列出本次实际交给王小丽的衣物和参考。</p>
          )}
        </div>
      </aside>

      <section className="flex min-h-[42rem] min-w-0 flex-col px-4 py-7 sm:px-8 lg:px-12 lg:py-10">
        <header className="border-b border-neutral-300 pb-6">
          <p className="text-[10px] tracking-[0.24em] text-neutral-500">ONE ASSISTANT / CURRENT CONTEXT: {currentWardrobe.name}</p>
          <h2 className="mt-2 font-serif text-3xl font-normal text-neutral-950">同一段对话，不同的衣橱上下文</h2>
          <p className="mt-3 max-w-xl text-sm leading-6 text-neutral-600">时间线会保留切换过程。王小丽回答时，只会拿到当前衣橱自己的历史和允许访问的单品。</p>
        </header>

        <div data-testid="chat-messages" className="flex-1 space-y-7 overflow-y-auto py-8">
          {session.timeline.length === 0 && !isLoading && (
            <div data-testid="chat-empty-state" className="max-w-lg border-l border-neutral-400 pl-5 text-sm leading-7 text-neutral-600">
              可以从一个具体情况开始，比如“今天很热，我想去健身穿什么”。这段说明只显示在页面上，不会发给模型。
            </div>
          )}
          {session.timeline.map((event, index) => {
            if (event.type === 'wardrobe-switch') {
              return (
                <div
                  key={`switch-${index}-${event.wardrobeId}`}
                  data-testid="timeline-event-wardrobe-switch"
                  className="flex items-center gap-4 py-2 text-[10px] tracking-[0.16em] text-neutral-400"
                >
                  <span className="h-px flex-1 bg-neutral-300" />
                  <span>已切换到 {event.wardrobeName}</span>
                  <span className="h-px flex-1 bg-neutral-300" />
                </div>
              );
            }
            const { message } = event;
            return (
              <article
                key={`message-${index}-${event.wardrobeId}-${message.content.slice(0, 16)}`}
                data-role={message.role}
                data-wardrobe-id={event.wardrobeId}
                className={message.role === 'user' ? 'ml-auto max-w-2xl' : 'mr-auto max-w-2xl'}
              >
                <p className="mb-2 text-[10px] tracking-[0.2em] text-neutral-400">
                  {message.role === 'user' ? '你' : '王小丽'} · {event.wardrobeName}
                </p>
                <div className={message.role === 'user'
                  ? 'border-l border-neutral-950 bg-neutral-900 px-5 py-4 text-sm leading-7 text-white'
                  : 'border-l border-neutral-400 bg-white px-5 py-4 text-sm leading-7 text-neutral-700'}
                >
                  {message.role === 'assistant' ? formatText(message.content) : message.content}
                </div>
              </article>
            );
          })}
          {isLoading && (
            <article data-testid="chat-streaming" className="mr-auto max-w-2xl">
              <p className="mb-2 text-[10px] tracking-[0.2em] text-neutral-400">王小丽 · {currentWardrobe.name}</p>
              <div className="border-l border-neutral-400 bg-white px-5 py-4 text-sm leading-7 text-neutral-700">
                {streamingText ? formatText(streamingText) : '正在看这个衣橱…'}
              </div>
            </article>
          )}
          {error?.wardrobeId === currentWardrobeId && (
            <div data-testid="chat-error" className="max-w-2xl border border-neutral-300 bg-white px-5 py-4 text-sm text-neutral-700">
              <p>{error.message}</p>
              <button type="button" onClick={retry} className="mt-3 border-b border-neutral-800 pb-0.5 text-xs tracking-[0.12em] text-neutral-900">重新生成</button>
            </div>
          )}
        </div>

        <div className="border-t border-neutral-300 pt-5">
          <label htmlFor="chat-input" className="sr-only">输入问题</label>
          <textarea
            id="chat-input"
            data-testid="chat-input"
            rows={3}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                sendMessage();
              }
            }}
            placeholder={`问王小丽关于「${currentWardrobe.name}」的问题`}
            className="w-full resize-none bg-transparent text-sm leading-6 text-neutral-900 outline-none placeholder:text-neutral-400"
          />
          <div className="mt-3 flex items-center justify-between gap-4">
            <p className="text-[10px] leading-4 text-neutral-400">Enter 发送 · Shift + Enter 换行</p>
            <button
              data-testid="chat-send"
              type="button"
              disabled={!input.trim() || isLoading}
              onClick={sendMessage}
              className="border border-neutral-900 bg-neutral-900 px-5 py-2 text-[11px] tracking-[0.16em] text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              {isLoading ? 'READING' : 'SEND'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
