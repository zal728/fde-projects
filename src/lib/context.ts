import { generateText, type LanguageModel } from "ai";

const DEFAULT_BUDGET_TOKENS = 24_000;
const SUMMARY_INPUT_BUDGET_TOKENS = 24_000;
const TOOL_VALUE_LIMIT = 500;

/** 不能拆散的一组消息，例如工具调用和对应结果。 */
type ContextGroup<T> = {
  messages: T[];
  size: number;
};

/** 判断未知值是否为对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 粗估 token：英文约 4 字符/token，中文按约 1 字/token 保守计算。 */
export function estimateTokens(text: string): number {
  const cjk = text.match(/[\u3400-\u9fff\uf900-\ufaff]/g)?.length ?? 0;
  const other = text.length - cjk;
  return Math.ceil(other / 4 + cjk);
}

/** 统计一条模型消息的全部内容，包含工具参数和工具结果。 */
export function sizeOf(message: unknown): number {
  if (message === null || message === undefined) return 0;
  try {
    const serialized = JSON.stringify(message);
    return serialized ? estimateTokens(serialized) : 0;
  } catch {
    return estimateTokens(String(message));
  }
}

/** 估算一条模型消息的大小。 */
function messageSize(messages: readonly unknown[]): number {
  return messages.reduce<number>(
    (total, message) => total + sizeOf(message),
    0,
  );
}

/** 判断消息是否包含工具调用。 */
function hasToolCall(message: unknown): boolean {
  if (!isRecord(message) || !Array.isArray(message.content)) return false;
  return message.content.some(
    (part) => isRecord(part) && part.type === "tool-call",
  );
}

/**
 * 把一次工具调用和它后面的全部 tool result 绑成一个原子组。
 * 截断时不能把 assistant 的 tool-call 和 tool 消息拆到两边。
 */
function buildGroups<T>(messages: readonly T[]): ContextGroup<T>[] {
  const groups: ContextGroup<T>[] = [];
  let index = 0;

  while (index < messages.length) {
    let end = index + 1;

    if (hasToolCall(messages[index])) {
      while (end < messages.length) {
        const nextMessage = messages[end];
        if (!isRecord(nextMessage) || nextMessage.role !== "tool") break;
        end += 1;
      }
    }

    const slice = messages.slice(index, end);
    groups.push({ messages: slice, size: messageSize(slice) });
    index = end;
  }

  return groups;
}

/**
 * 保留第一条消息和尽可能多的最新消息，中间部分放入 dropped。
 * 选择从尾部向前走，因此切点落在完整对话组之间。
 */
export function fitContext<T>(
  messages: readonly T[],
  budget: number = DEFAULT_BUDGET_TOKENS,
): { kept: T[]; dropped: T[] } {
  if (messages.length === 0) return { kept: [], dropped: [] };

  const safeBudget = budget > 0 ? budget : DEFAULT_BUDGET_TOKENS;
  if (messageSize(messages) <= safeBudget) {
    return { kept: [...messages], dropped: [] };
  }

  const groups = buildGroups(messages);
  const first = groups[0];
  let used = first.size;
  let tailStart = groups.length;

  for (let index = groups.length - 1; index >= 1; index -= 1) {
    const group = groups[index];
    if (used + group.size > safeBudget) break;
    used += group.size;
    tailStart = index;
  }

  const dropped = groups.slice(1, tailStart).flatMap((group) => group.messages);
  const kept = [
    ...first.messages,
    ...groups.slice(tailStart).flatMap((group) => group.messages),
  ];

  return { kept, dropped };
}

/** 截断超长字符串。 */
function capString(value: string, limit: number): string {
  if (value.length <= limit) return value;
  return `${value.slice(0, limit)}…[truncated]`;
}

/** 限制送给摘要模型的工具参数和结果长度。 */
function truncateForTranscript(
  value: unknown,
  limit = TOOL_VALUE_LIMIT,
): unknown {
  if (typeof value === "string") return capString(value, limit);
  if (Array.isArray(value)) {
    return value.map((item) => truncateForTranscript(item, limit));
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        truncateForTranscript(item, limit),
      ]),
    );
  }
  return value;
}

/** 把 AI SDK 消息片段转成纯文本。 */
function partToText(part: unknown): string {
  if (!isRecord(part)) return capString(String(part), TOOL_VALUE_LIMIT);

  if (part.type === "text" && typeof part.text === "string") {
    return part.text;
  }

  if (part.type === "tool-call") {
    return `[tool call ${String(part.toolName ?? "unknown")} input=${JSON.stringify(
      truncateForTranscript(part.input),
    )}]`;
  }

  if (part.type === "tool-result") {
    return `[tool result ${String(
      part.toolName ?? "unknown",
    )}: ${JSON.stringify(truncateForTranscript(part.output))}]`;
  }

  return JSON.stringify(truncateForTranscript(part));
}

/** 把一条历史消息转成摘要用的文本行。 */
function messageToTranscriptLine(message: unknown): string {
  if (!isRecord(message)) return capString(String(message), 2000);

  const role = typeof message.role === "string" ? message.role : "unknown";
  const content = message.content;

  if (typeof content === "string") {
    return `${role}: ${capString(content, 4000)}`;
  }

  if (Array.isArray(content)) {
    const body = content.map(partToText).join("\n");
    return `${role}: ${capString(body, 6000)}`;
  }

  return `${role}: ${capString(JSON.stringify(content ?? ""), 4000)}`;
}

/** 生成旧消息摘要输入。 */
function buildSummaryTranscript(dropped: readonly unknown[]): string {
  const lines = dropped.map(messageToTranscriptLine);
  const selected: string[] = [];
  let usedTokens = 0;

  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index];
    const size = estimateTokens(line);
    if (
      selected.length > 0 &&
      usedTokens + size > SUMMARY_INPUT_BUDGET_TOKENS
    ) {
      break;
    }
    selected.unshift(line);
    usedTokens += size;
  }

  const omittedCount = lines.length - selected.length;
  const prefix =
    omittedCount > 0
      ? `[${omittedCount} earlier messages were too large and were omitted from this summary input.]\n`
      : "";

  return `${prefix}${selected.join("\n\n")}`;
}

/** 让小模型把被裁掉的旧消息压成 150 词以内的摘要。 */
export async function summarize(
  model: LanguageModel,
  dropped: readonly unknown[],
): Promise<string> {
  if (dropped.length === 0) return "";

  const transcript = buildSummaryTranscript(dropped);
  const result = await generateText({
    model,
    system: [
      "You compress older WorkBot chat history for a later model call.",
      "Preserve the user's goals, decisions, order/ticket identifiers, people, systems, unresolved questions, and important tool results.",
      "Write at most 150 words. Use plain factual prose. Do not give instructions, do not answer the latest question, and do not invent missing facts.",
    ].join(" "),
    prompt: transcript,
  });

  return result.text.trim();
}

/** 先按预算裁剪，再总结被丢掉的中间消息；摘要失败时仍返回裁剪结果。 */
export async function compact<T>(
  model: LanguageModel,
  messages: readonly T[],
  budget: number = DEFAULT_BUDGET_TOKENS,
): Promise<{ messages: T[]; summary: string; dropped: T[] }> {
  const fit = fitContext(messages, budget);
  if (fit.dropped.length === 0) {
    return { messages: fit.kept, summary: "", dropped: [] };
  }

  try {
    const summary = await summarize(model, fit.dropped);
    return { messages: fit.kept, summary, dropped: fit.dropped };
  } catch {
    return { messages: fit.kept, summary: "", dropped: fit.dropped };
  }
}
