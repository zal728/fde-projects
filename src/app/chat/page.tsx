import type { Metadata } from "next";

import { ChatWorkspace } from "@/components/chat/chat-workspace";

export const metadata: Metadata = {
  title: "Chat",
};

/** 公开聊天路由，挂载聊天工作区。 */
export default function ChatPage() {
  return <ChatWorkspace />;
}
