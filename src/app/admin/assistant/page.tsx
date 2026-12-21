import type { Metadata } from "next";

import { Chat } from "@/components/chat/chat";

export const metadata: Metadata = {
  title: "Assistant",
};

/**
 * 后台助手：直接复用公开页的 Chat 和同一个 /api/chat。
 * 固定的独立会话 id，和 /chat 的会话互不干扰；今天不做后台侧的历史列表。
 */
export default function AdminAssistantPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Assistant</h1>
      <div className="h-[70vh] overflow-hidden rounded-xl border border-border bg-background">
        <Chat id="admin-assistant" placeholder="Ask WorkBot in the console" />
      </div>
    </div>
  );
}
