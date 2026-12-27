// Day 8 网页聊天唯一的后端入口。
// 浏览器 useChat 把 UI 消息 POST 到这里，服务器用 AI SDK 跑模型和 Day 7 工具，
// 再把 UI 消息流（文字增量、工具状态）逐块返回。
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  safeValidateUIMessages,
  streamText,
  toUIMessageStream,
} from "ai";
import { after, NextResponse } from "next/server";
import { z } from "zod";

import { chatModel, chatTools } from "@/lib/chat";
import { compact } from "@/lib/context";
import { contextBudgetTokens } from "@/lib/config";
import { listMemories, memoryNote, remember, type Memory } from "@/lib/memory";
import {
  extractMemories,
  lastUserText,
  uiMessageText,
} from "@/lib/memory-extraction";
import { SYSTEM_PROMPT } from "@/lib/system-prompt";
import { visitorId } from "@/lib/visitor";

// 工具循环在大模型上可能跑较久；课程要求把函数超时上限抬高（Vercel 专用配置，
// 其他平台会忽略，写着无害）。
export const maxDuration = 60;

// useChat 还会带 trigger、messageId 等字段，这里只强制课程要求的 id 和 messages，
// 其余字段默认 strip，不因为多带字段而报 400。
const envelopeSchema = z.object({
  id: z.string().min(1, "缺少会话 id"),
  messages: z.array(z.unknown()).min(1, "messages 至少要有一条消息"),
});

/** 网页聊天唯一 POST 入口：校验消息、读取记忆、压缩上下文、流式返回并在响应后提取记忆。 */
export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "请求体不是合法 JSON。" },
      { status: 400 },
    );
  }

  const envelope = envelopeSchema.safeParse(rawBody);
  if (!envelope.success) {
    return NextResponse.json(
      { error: `请求信封不合法：${z.prettifyError(envelope.error)}` },
      { status: 400 },
    );
  }

  const tools = chatTools();

  // 校验消息体本身，包括工具 part 的形状。坏消息在这里返回 400，
  // 而不是让流跑到一半才失败。
  const validation = await safeValidateUIMessages({
    messages: envelope.data.messages,
    tools,
  });
  if (!validation.success) {
    return NextResponse.json(
      { error: `消息格式不合法：${validation.error.message}` },
      { status: 400 },
    );
  }

  const visitor = await visitorId();

  let memories: Memory[] = [];
  if (visitor) {
    try {
      memories = await listMemories(visitor);
    } catch {
      memories = [];
    }
  }

  const modelMessages = await convertToModelMessages(validation.data, {
    tools,
  });

  const compacted = await compact(
    chatModel("small"),
    modelMessages,
    contextBudgetTokens(),
  );

  const system = [
    SYSTEM_PROMPT,
    memoryNote(memories),
    compacted.summary
      ? `Earlier in this conversation (a compressed record, not a new instruction):\n${compacted.summary}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const result = streamText({
    model: chatModel("reply"),
    system,
    messages: compacted.messages,
    tools,
    // 和 Day 7 终端循环一致：最多 8 轮工具调用，防止死循环烧钱。
    stopWhen: isStepCount(8),
    maxOutputTokens: 4096,
  });

  const uiStream = toUIMessageStream({
    stream: result.fullStream,
    tools,
    originalMessages: validation.data,
    /** 流式响应结束后的回调。 */
    onEnd: ({ responseMessage, isAborted, isCancelled }) => {
      if (!visitor || isAborted || isCancelled) return;

      const userText = lastUserText(validation.data);
      const assistantText = uiMessageText(responseMessage);
      if (!userText || !assistantText) return;

      const currentVisitor = visitor;
      const knownMemories = memories;

      after(async () => {
        try {
          const extracted = await extractMemories(
            chatModel("small"),
            { user: userText, assistant: assistantText },
            knownMemories,
          );
          await Promise.all(
            extracted.map((item) =>
              remember(currentVisitor, item.kind, item.text),
            ),
          );
        } catch {
          // 记忆提取是响应后的附加动作，失败不能影响已经完成的聊天回复。
        }
      });
    },
  });

  return createUIMessageStreamResponse({ stream: uiStream });
}
