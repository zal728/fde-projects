import { generateText, Output, type LanguageModel, type UIMessage } from "ai";
import { z } from "zod";

import { memoryKinds, type Memory, type MemoryKind } from "./memory";

const extractionSchema = z.object({
  memories: z
    .array(
      z.object({
        kind: z.enum(memoryKinds),
        text: z.string().min(1).max(300),
      }),
    )
    .max(3),
});

/** 模型提取出的一条长期记忆。 */
export type ExtractedMemory = {
  kind: MemoryKind;
  text: string;
};

/** 一轮用户问题和助手回答。 */
export type ConversationExchange = {
  user: string;
  assistant: string;
};

/** 规范化空白和大小写，用于去重。 */
function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** 生成记忆去重键。 */
function dedupeKey(text: string): string {
  return normalize(text).toLowerCase();
}

/** 判断文本是否非空且长度合法。 */
function knownText(item: Memory | string): string {
  return typeof item === "string" ? item : item.text;
}

/** 从一轮问答里提取最多 3 条值得跨会话保留的用户事实。 */
export async function extractMemories(
  model: LanguageModel,
  exchange: ConversationExchange,
  known: readonly (Memory | string)[] = [],
): Promise<ExtractedMemory[]> {
  const user = normalize(exchange.user);
  const assistant = normalize(exchange.assistant);
  if (!user || !assistant) return [];

  const knownLines = known.map(knownText).map(normalize).filter(Boolean);

  const system = [
    "You extract durable facts about the person using WorkBot.",
    "Only keep preferences, people/teams/systems, and ongoing cases with useful identifiers.",
    "Do not keep the assistant's answers, one-off questions, temporary calculations, passwords, API keys, or secrets.",
    "Write each fact as one concise English third-person sentence starting with 'The person'. Translate other languages to English, but preserve names, order numbers, ticket ids, and system names exactly.",
    "Return at most 3 new facts. Return an empty array when nothing durable was said.",
    knownLines.length > 0
      ? `Already known; do not repeat these or near-identical facts:\n${knownLines
          .map((line) => `- ${line}`)
          .join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const result = await generateText({
    model,
    system,
    prompt: `User: ${user}\n\nAssistant: ${assistant}`,
    output: Output.object({
      schema: extractionSchema,
      name: "memories",
    }),
  });

  const extracted = result.output?.memories ?? [];
  const seen = new Set(knownLines.map(dedupeKey));
  const fresh: ExtractedMemory[] = [];

  for (const item of extracted) {
    const text = normalize(item.text);
    const key = dedupeKey(text);
    if (!text || text.length > 300 || seen.has(key)) continue;
    seen.add(key);
    fresh.push({ kind: item.kind, text });
    if (fresh.length >= 3) break;
  }

  return fresh;
}

/** 从 AI SDK UI 消息里取纯文本，供回复结束后的记忆提取使用。 */
export function uiMessageText(message?: UIMessage): string {
  if (!message) return "";
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("\n")
    .trim();
}

/** 取消息列表中最后一条用户文本。 */
export function lastUserText(messages: readonly UIMessage[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === "user") {
      return uiMessageText(message);
    }
  }
  return "";
}
