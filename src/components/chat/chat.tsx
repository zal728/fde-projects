"use client";

import { DefaultChatTransport, type UIMessage } from "ai";
import { useChat } from "@ai-sdk/react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { Message } from "./message";

export interface ChatProps {
  /** 会话 id。不同 id 是完全独立的对话（公开页和后台用不同 id）。 */
  id: string;
  /** 首次挂载时的历史消息；切换会话靠 key 重挂载来重新灌入。 */
  initialMessages?: UIMessage[];
  /** 一整轮回复结束后回调一次，页面用来持久化，而不是每个 token 存一次。 */
  onFinishMessages?: (messages: UIMessage[]) => void;
  placeholder?: string;
}

export function Chat({
  id,
  initialMessages,
  onFinishMessages,
  placeholder = "Message WorkBot",
}: ChatProps) {
  // 只在挂载时取一次初始消息，避免保存后父组件重渲染把正在进行的对话重置。
  const [seedMessages] = useState<UIMessage[]>(initialMessages ?? []);
  const transport = useMemo(
    () => new DefaultChatTransport({ api: "/api/chat" }),
    [],
  );

  const { messages, sendMessage, status, stop, error, clearError } = useChat({
    id,
    messages: seedMessages,
    transport,
    onFinish: ({ messages: finishedMessages }) => {
      onFinishMessages?.(finishedMessages);
    },
  });

  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  // 用户是否贴在底部。上翻历史时不自动拽回，滚回底部后恢复跟随。
  const stickToBottomRef = useRef(true);

  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottomRef.current) {
      el.scrollTo({ top: el.scrollHeight });
    }
  }, [messages, status]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  async function submit() {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    await sendMessage({ text });
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6">
          {messages.length === 0 && status !== "submitted" && (
            <div className="pt-20 text-center text-sm text-muted-foreground">
              问点什么，例如 “What is 18% of 2450?”
            </div>
          )}

          {messages.map((message) => (
            <Message key={message.id} message={message} />
          ))}

          {status === "submitted" && (
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 animate-pulse rounded-full bg-current" />
              <span className="size-2 animate-pulse rounded-full bg-current [animation-delay:150ms]" />
              <span className="size-2 animate-pulse rounded-full bg-current [animation-delay:300ms]" />
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="mx-auto w-full max-w-3xl px-4">
          <div className="mb-2 flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <span className="break-words">{error.message}</span>
            <button
              type="button"
              onClick={clearError}
              className="shrink-0 underline"
            >
              关闭
            </button>
          </div>
        </div>
      )}

      <div className="border-t border-border">
        <form
          className="mx-auto flex w-full max-w-3xl items-end gap-2 px-4 py-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                void submit();
              }
            }}
            placeholder={placeholder}
            rows={1}
            className="max-h-40 min-h-10 resize-none py-2"
          />
          {busy ? (
            <Button
              type="button"
              variant="outline"
              className="h-10"
              onClick={() => void stop()}
            >
              Stop
            </Button>
          ) : (
            <Button type="submit" className="h-10" disabled={!input.trim()}>
              Send
            </Button>
          )}
        </form>
      </div>
    </div>
  );
}
