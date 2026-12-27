"use client";

import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import {
  getConversations,
  getServerConversations,
  subscribe,
} from "@/lib/conversations";

/** 会话列表需要的会话数据和选择、新建回调。 */
interface ConversationListProps {
  activeId: string | null;
  /** 选择一个历史会话。 */
  onSelect: (id: string) => void;
  /** 新建会话。 */
  onNew: () => void;
}

/** 桌面端左侧会话栏；窄屏退化成下拉框 + 新建按钮。 */
export function ConversationList({
  activeId,
  onSelect,
  onNew,
}: ConversationListProps) {
  const conversations = useSyncExternalStore(
    subscribe,
    getConversations,
    getServerConversations,
  );

  return (
    <>
      {/* 手机端：下拉选择 */}
      <div className="flex items-center gap-2 border-b border-border p-2 md:hidden">
        <Button size="sm" variant="outline" onClick={onNew}>
          New
        </Button>
        <select
          aria-label="选择会话"
          className="min-w-0 flex-1 truncate rounded-md border border-input bg-background px-2 py-1.5 text-sm"
          value={activeId ?? ""}
          onChange={(event) => {
            if (event.target.value) onSelect(event.target.value);
          }}
        >
          {activeId && !conversations.some((item) => item.id === activeId) && (
            <option value={activeId}>新会话</option>
          )}
          {conversations.map((conversation) => (
            <option key={conversation.id} value={conversation.id}>
              {conversation.title}
            </option>
          ))}
        </select>
      </div>

      {/* 桌面端：侧栏 */}
      <aside className="hidden w-64 shrink-0 flex-col gap-3 border-r border-border p-3 md:flex">
        <Button variant="outline" className="w-full" onClick={onNew}>
          New chat
        </Button>
        <nav className="flex-1 space-y-1 overflow-y-auto">
          {conversations.length === 0 && (
            <p className="px-2 py-4 text-xs text-muted-foreground">
              还没有历史会话，发一条消息开始。
            </p>
          )}
          {conversations.map((conversation) => {
            const active = conversation.id === activeId;
            return (
              <button
                key={conversation.id}
                type="button"
                onClick={() => onSelect(conversation.id)}
                className={`block w-full truncate rounded-md px-2 py-1.5 text-left text-sm ${
                  active
                    ? "bg-muted font-medium"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                }`}
              >
                {conversation.title}
              </button>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
