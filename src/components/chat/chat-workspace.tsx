"use client";

import { useId, useState, useSyncExternalStore } from "react";
import type { UIMessage } from "ai";

import { Chat } from "./chat";
import { ConversationList } from "./conversation-list";
import {
  getConversations,
  getServerConversations,
  subscribe,
  upsertConversation,
} from "@/lib/conversations";

/**
 * /chat 主工作区。
 *
 * 当前会话 id 不从 effect 里生成，而是从会话 store 派生：
 * 用户手动新建/选择时用事件里记下的 id；否则打开最近一条；
 * 一个会话都没有时用 React useId 作为临时草稿 id（服务端/客户端一致，
 * 不会把随机会话 id 烤进预渲染 HTML，也不会 hydration 不一致）。
 */
export function ChatWorkspace() {
  const conversations = useSyncExternalStore(
    subscribe,
    getConversations,
    getServerConversations,
  );
  const draftId = useId();

  // 用户显式选择的已有会话；newChatId 是点了 New chat 后的空白新会话。
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newChatId, setNewChatId] = useState<string | null>(null);

  const activeId = newChatId ?? selectedId ?? conversations[0]?.id ?? draftId;

  const activeMessages: UIMessage[] =
    conversations.find((conversation) => conversation.id === activeId)
      ?.messages ?? [];

  /** 切换到指定历史会话。 */
  function openConversation(id: string) {
    setNewChatId(null);
    setSelectedId(id);
  }

  /** 创建并切换到一个新会话。 */
  function startNewChat() {
    setSelectedId(null);
    setNewChatId(crypto.randomUUID());
  }

  return (
    <div className="flex h-[calc(100dvh-4rem)] min-h-0 flex-col md:flex-row">
      <ConversationList
        activeId={activeId}
        onSelect={openConversation}
        onNew={startNewChat}
      />

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Chat
          key={activeId}
          id={activeId}
          initialMessages={activeMessages}
          onFinishMessages={(messages) => {
            upsertConversation(activeId, messages);
          }}
        />
      </main>
    </div>
  );
}
