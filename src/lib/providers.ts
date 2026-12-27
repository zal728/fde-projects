// 两家模型厂商的统一适配层。
// 对上（session / cli）只暴露 Provider 这一个形状；
// 对下分别调用 Anthropic 和 OpenAI 的 SDK，把字段名差异关在这个文件里。
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

import type { ToolResult } from "./tools/types";

/** 支持的模型协议：Anthropic 兼容协议或 OpenAI Responses 协议。 */
export type ProviderName = "anthropic" | "openai";
/** 新一代模型使用的推理强度档位。 */
export type Effort = "low" | "medium" | "high";

/** 发给模型的一条聊天消息，包含角色和文本内容。 */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** 一个可选择模型的名称、能力和价格信息。 */
export interface ModelInfo {
  id: string;
  label: string;
  // 每百万 token 的美元单价；null = 厂商没公开/我们没登记，/cost 只报 token 不报钱
  inputPricePerMTok: number | null;
  outputPricePerMTok: number | null;
  // 这一代 reasoning/adaptive 模型用 effort 调思考强度，会拒绝 temperature，
  // 所以标 false；只有明确支持 temperature 的旧模型才标 true。
  acceptsTemperature: boolean;
}

/** 发给模型的工具声明；inputSchema 已经是两家都能接收的 JSON Schema。 */
export interface ToolDeclaration {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

/** 工具开始执行时传给界面的信息。 */
export interface ToolStartInfo {
  id?: string;
  name: string;
  input: unknown;
}

/** 一次工具调用的名称、参数和执行结果。 */
export interface ToolCallInfo extends ToolStartInfo {
  id: string;
  output: string;
  isError: boolean;
}

/** 模型流式输出过程中可以监听的事件集合。 */
export interface StreamEvents {
  /** 模型文本增量，包含调用工具前的说明和最终回答。 */
  text?: (chunk: string) => void;
  /** 工具开始执行前触发，CLI 用来显示“正在调用什么”。 */
  toolStart?: (call: ToolStartInfo) => void;
  /** 工具执行结束后触发；失败也会触发，错误通过 isError 标识。 */
  tool?: (call: ToolCallInfo) => void;
}

/** 本地工具执行函数的统一形状。 */
export type RunTool = (name: string, input: unknown) => Promise<ToolResult>;

/** 一次模型请求需要的模型、消息、工具、密钥和回调等参数。 */
export interface CompletionOptions {
  model: string;
  system: string;
  messages: ChatMessage[];
  maxTokens: number;
  effort?: Effort;
  temperature?: number;
  stopSequences?: string[];
  tools?: ToolDeclaration[];
  runTool?: RunTool;
  /** 最多执行多少轮工具，默认 8；达到后再请求一次无工具最终回答。 */
  maxToolRounds?: number;
}

/** 一次请求消耗的输入、输出和总 token 数。 */
export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

/** 模型整轮结束后的最终文本、用量和工具调用记录。 */
export interface StreamResult extends TokenUsage {
  /** 最后一轮模型文本；中间“我先查一下”不会被 Session 当成最终答案落库。 */
  text: string;
}

/** 所有模型厂商适配层都必须实现的统一接口。 */
export interface Provider {
  name: ProviderName;
  models: ModelInfo[];
  defaultModel: string;
  /** 发起一次流式模型请求，并把文本、工具事件和最终结果通过回调返回。 */
  stream(
    options: CompletionOptions,
    events?: StreamEvents,
  ): Promise<StreamResult>;
}

/** 工具循环中等待执行的一次模型调用。 */
interface PendingToolCall {
  id: string;
  name: string;
  input: unknown;
}

// 价格来源：各家官方定价页，2026-12 核对。改价只改这张表。
// 本项目默认把 Anthropic 协议指向 DeepSeek 兼容端点（ANTHROPIC_BASE_URL），
// 所以 DeepSeek 两个模型放在最前、第一个即默认模型。
// DeepSeek 价格为“空闲时段、缓存未命中”的每百万 token 美元价；
// 高峰约翻倍，命中缓存的输入极便宜，这里只做量级估算。
const ANTHROPIC_MODELS: ModelInfo[] = [
  {
    id: "deepseek-flash",
    label: "DeepSeek Flash（默认，快且便宜）",
    inputPricePerMTok: 0.15,
    outputPricePerMTok: 0.6,
    acceptsTemperature: true,
  },
  {
    id: "deepseek-v4-pro",
    label: "DeepSeek V4 Pro（更强）",
    inputPricePerMTok: 0.66,
    outputPricePerMTok: 1.98,
    acceptsTemperature: true,
  },
  {
    id: "claude-haiku-5-5",
    label: "Haiku 5.5 · 快且便宜（需 Anthropic 原厂端点或 key）",
    inputPricePerMTok: 0.1,
    outputPricePerMTok: 0.5,
    acceptsTemperature: false,
  },
  {
    id: "claude-sonnet-5-5",
    label: "Sonnet 5.5 · 速度和智力均衡",
    inputPricePerMTok: 2,
    outputPricePerMTok: 10,
    acceptsTemperature: false,
  },
  {
    id: "claude-opus-5-5",
    label: "Opus 5.5 · 最强，复杂推理",
    inputPricePerMTok: 4,
    outputPricePerMTok: 20,
    acceptsTemperature: false,
  },
];

const OPENAI_MODELS: ModelInfo[] = [
  {
    id: "gpt-5.4-mini",
    label: "GPT-5.4 mini · 最快最便宜，默认",
    inputPricePerMTok: 0.75,
    outputPricePerMTok: 4.5,
    acceptsTemperature: false,
  },
  {
    id: "gpt-5.4",
    label: "GPT-5.4 · 更强的主力模型",
    inputPricePerMTok: 2.5,
    outputPricePerMTok: 15,
    acceptsTemperature: false,
  },
];

/** 创建 Provider 时可注入的 SDK 客户端或请求依赖，主要方便测试。 */
export interface ProviderDeps {
  // 只有测试会注入：假 fetch 和假 key。生产环境不传，SDK 自己读环境变量。
  fetch?: typeof fetch;
  apiKey?: string;
}

/** 判断未知值是不是普通对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 在工具轮数接近上限时，提醒模型基于已有结果作答。 */
function toolBudgetSystemPrompt(system: string, reachedLimit: boolean): string {
  if (!reachedLimit) return system;
  return `${system}\n\nThe tool-call budget has been reached. Do not request more tools. Answer now using the tool results already available, and say plainly if something could not be completed.`;
}

/** 并行执行同一轮工具，但 Promise.all 保持输入顺序，方便按顺序回传结果。 */
async function executeToolCalls(
  calls: PendingToolCall[],
  runTool: RunTool | undefined,
  events: StreamEvents,
): Promise<ToolCallInfo[]> {
  return Promise.all(
    calls.map(async (call): Promise<ToolCallInfo> => {
      events.toolStart?.(call);

      let result: ToolResult;
      if (!runTool) {
        result = {
          ok: false,
          output: "Tool execution is not configured for this session.",
        };
      } else {
        try {
          result = await runTool(call.name, call.input);
        } catch (error) {
          result = {
            ok: false,
            output: error instanceof Error ? error.message : String(error),
          };
        }
      }

      const info: ToolCallInfo = {
        ...call,
        output: result.output,
        isError: !result.ok,
      };
      events.tool?.(info);
      return info;
    }),
  );
}

/** 从 Anthropic 协议响应中取出工具调用块。 */
function extractAnthropicToolCalls(finalMessage: unknown): PendingToolCall[] {
  if (!isRecord(finalMessage) || !Array.isArray(finalMessage.content))
    return [];

  const toolBlocks = finalMessage.content.filter(
    (block): block is Record<string, unknown> =>
      isRecord(block) && block.type === "tool_use",
  );

  return toolBlocks.map((block) => ({
    id: typeof block.id === "string" ? block.id : "",
    name: typeof block.name === "string" ? block.name : "",
    input: isRecord(block.input) ? block.input : block.input,
  }));
}

/** 检查 Anthropic 工具 JSON 是否因输出截断而不完整；不完整时不执行工具。 */
function assertCompleteAnthropicCalls(calls: PendingToolCall[]): void {
  const incomplete = calls.some(
    (call) => !call.id || !call.name || !isRecord(call.input),
  );

  if (incomplete) {
    throw new Error(
      "The model returned an incomplete tool call. No tool was executed; retry the request with a larger max token limit.",
    );
  }
}

/** 从 OpenAI Responses 输出中取出函数调用。 */
function extractOpenAIFunctionCalls(output: unknown[]): PendingToolCall[] {
  return output
    .filter(
      (item): item is Record<string, unknown> =>
        isRecord(item) && item.type === "function_call",
    )
    .map((item) => ({
      id: typeof item.call_id === "string" ? item.call_id : "",
      name: typeof item.name === "string" ? item.name : "",
      // 先保留 JSON 字符串；参数解析错误时不进入真实工具。
      input: typeof item.arguments === "string" ? item.arguments : "{}",
    }));
}

/** 创建 Anthropic 协议适配实现，DeepSeek 可通过 baseURL 复用这套协议。 */
export function anthropic(deps: ProviderDeps = {}): Provider {
  // 第一次真正发请求时才 new SDK。这样切到一个没配 key 的厂商，
  // 不会在“切换”那一刻炸，而是在发消息时被 session 的 try/catch 接住并提示。
  let client: Anthropic | null = null;
  /** 懒创建 SDK 客户端，确保运行时环境变量和测试注入生效。 */
  const getClient = () => {
    client ??= new Anthropic({
      apiKey: deps.apiKey,
      fetch: deps.fetch,
      maxRetries: 3, // 429 / 5xx（含 529 overloaded）SDK 自动指数退避重试 3 次
    });
    return client;
  };

  return {
    name: "anthropic",
    models: ANTHROPIC_MODELS,
    defaultModel: ANTHROPIC_MODELS[0].id,

    /** 发起一次流式模型请求，并把文本、工具事件和最终结果通过回调返回。 */
    async stream(options, events = {}) {
      const sdk = getClient();
      const maxToolRounds = options.maxToolRounds ?? 8;

      // temperature 按模型能力发送：DeepSeek 兼容端点支持（0~2），
      // 而 Claude 5.x 会拒绝，只有模型表标 true 才放进请求体。
      const modelInfo = ANTHROPIC_MODELS.find((m) => m.id === options.model);
      const sendTemperature =
        options.temperature !== undefined &&
        modelInfo?.acceptsTemperature === true;

      const messages: Record<string, unknown>[] = options.messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      let inputTokens = 0;
      let outputTokens = 0;
      let finalText = "";

      for (let round = 0; ; round += 1) {
        const canUseTools =
          Boolean(options.tools?.length && options.runTool) &&
          round < maxToolRounds;

        const params = {
          model: options.model,
          system: toolBudgetSystemPrompt(
            options.system,
            round >= maxToolRounds,
          ),
          messages,
          max_tokens: options.maxTokens,
          ...(sendTemperature ? { temperature: options.temperature } : {}),
          // 思考强度用 effort；DeepSeek 兼容端点也认 output_config.effort。
          ...(options.effort
            ? { output_config: { effort: options.effort } }
            : {}),
          ...(options.stopSequences?.length
            ? { stop_sequences: options.stopSequences }
            : {}),
          ...(canUseTools
            ? {
                tools: options.tools!.map((tool) => ({
                  name: tool.name,
                  description: tool.description,
                  input_schema: tool.inputSchema,
                })),
              }
            : {}),
          stream: true,
        } as unknown as Anthropic.MessageCreateParamsStreaming;

        const stream = sdk.messages.stream(params);
        let roundText = "";
        stream.on("text", (chunk) => {
          roundText += chunk;
          events.text?.(chunk);
        });

        // 等整条回复结束，finalMessage 里有合并好的 usage 和完整 content blocks。
        const finalMessage = (await stream.finalMessage()) as unknown as Record<
          string,
          unknown
        >;
        const usage = isRecord(finalMessage.usage) ? finalMessage.usage : {};
        inputTokens += Number(usage.input_tokens ?? 0);
        outputTokens += Number(usage.output_tokens ?? 0);
        finalText = roundText;

        const stopReason = finalMessage.stop_reason;
        const toolCalls = extractAnthropicToolCalls(finalMessage);

        // 截断时工具 JSON 可能只写了一半。宁可让整轮失败，也不能执行残缺参数。
        if (stopReason === "max_tokens" && toolCalls.length > 0) {
          throw new Error(
            "The model response was truncated in the middle of a tool call. No tool was executed; retry with a larger max token limit.",
          );
        }

        if (
          stopReason !== "tool_use" ||
          toolCalls.length === 0 ||
          !canUseTools
        ) {
          break;
        }

        assertCompleteAnthropicCalls(toolCalls);

        // 完整 assistant content 必须原样回传，包括 text 和 tool_use blocks。
        messages.push({
          role: "assistant",
          content: finalMessage.content,
        });

        const results = await executeToolCalls(
          toolCalls,
          options.runTool,
          events,
        );

        // DeepSeek/Anthropic 要求同一批 tool_result 放在同一条 user 消息里，
        // 且不要在工具结果之间插入普通文本。
        messages.push({
          role: "user",
          content: results.map((result) => ({
            type: "tool_result",
            tool_use_id: result.id,
            content: result.output,
            is_error: result.isError,
          })),
        });
      }

      return { text: finalText, inputTokens, outputTokens };
    },
  };
}

/** 创建 OpenAI Responses 协议适配实现。 */
export function openai(deps: ProviderDeps = {}): Provider {
  let client: OpenAI | null = null;
  /** 懒创建 SDK 客户端，确保运行时环境变量和测试注入生效。 */
  const getClient = () => {
    client ??= new OpenAI({
      apiKey: deps.apiKey,
      fetch: deps.fetch,
      maxRetries: 3,
    });
    return client;
  };

  return {
    name: "openai",
    models: OPENAI_MODELS,
    defaultModel: OPENAI_MODELS[0].id,

    /** 发起一次流式模型请求，并把文本、工具事件和最终结果通过回调返回。 */
    async stream(options, events = {}) {
      const sdk = getClient();
      const maxToolRounds = options.maxToolRounds ?? 8;

      // 只有模型表明确支持 temperature 才发送；这一代 reasoning 模型发了会 400。
      // 价格表外的未知模型查不到能力标记，保守起见也不发。
      const modelInfo = OPENAI_MODELS.find((m) => m.id === options.model);
      const sendTemperature =
        options.temperature !== undefined &&
        modelInfo?.acceptsTemperature === true;

      const input: Record<string, unknown>[] = options.messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      let inputTokens = 0;
      let outputTokens = 0;
      let finalText = "";

      for (let round = 0; ; round += 1) {
        const canUseTools =
          Boolean(options.tools?.length && options.runTool) &&
          round < maxToolRounds;

        const params = {
          model: options.model,
          // OpenAI 把系统提示词放在 instructions，而不是 messages 里的 system 角色。
          instructions: toolBudgetSystemPrompt(
            options.system,
            round >= maxToolRounds,
          ),
          input,
          max_output_tokens: options.maxTokens,
          ...(options.effort ? { reasoning: { effort: options.effort } } : {}),
          ...(sendTemperature ? { temperature: options.temperature } : {}),
          ...(options.stopSequences?.length
            ? { stop: options.stopSequences }
            : {}),
          ...(canUseTools
            ? {
                tools: options.tools!.map((tool) => ({
                  type: "function",
                  name: tool.name,
                  description: tool.description,
                  parameters: tool.inputSchema,
                  strict: true,
                })),
              }
            : {}),
          stream: true,
        } as unknown as OpenAI.Responses.ResponseCreateParamsStreaming;

        const stream = await sdk.responses.create(params);

        let roundText = "";
        let response: Record<string, unknown> | null = null;
        let incomplete = false;

        for await (const event of stream) {
          if (event.type === "response.output_text.delta") {
            const delta = (event as unknown as { delta?: string }).delta;
            if (delta) {
              roundText += delta;
              events.text?.(delta);
            }
          } else if (event.type === "response.completed") {
            response = (
              event as unknown as { response: Record<string, unknown> }
            ).response;
          } else if (event.type === "response.incomplete") {
            response = (
              event as unknown as { response: Record<string, unknown> }
            ).response;
            incomplete = true;
          } else if (event.type === "response.failed") {
            const failed = event as unknown as {
              response?: { error?: { message?: string } };
            };
            throw new Error(
              failed.response?.error?.message ?? "OpenAI response failed",
            );
          }
        }

        if (!response) {
          throw new Error("OpenAI stream ended without a completed response.");
        }

        const usage = isRecord(response.usage) ? response.usage : {};
        inputTokens += Number(usage.input_tokens ?? 0);
        outputTokens += Number(usage.output_tokens ?? 0);
        finalText =
          typeof response.output_text === "string"
            ? response.output_text
            : roundText;

        const outputItems = Array.isArray(response.output)
          ? response.output
          : [];
        const toolCalls = extractOpenAIFunctionCalls(outputItems);

        // incomplete 时 function_call 的 arguments 可能不完整，不能执行。
        if (incomplete && toolCalls.length > 0) {
          throw new Error(
            "The OpenAI response was incomplete in the middle of a tool call. No tool was executed; retry with a larger max output token limit.",
          );
        }

        if (
          response.status !== "completed" ||
          toolCalls.length === 0 ||
          !canUseTools
        ) {
          break;
        }

        // 必须保留原始 output 项（reasoning、message、function_call 等），
        // 不能只把函数调用抽出来，否则下一轮 Responses 上下文不完整。
        for (const item of outputItems) {
          if (isRecord(item)) input.push(item);
        }

        const parsedCalls: PendingToolCall[] = [];
        const parseErrors = new Map<string, string>();

        for (const call of toolCalls) {
          try {
            parsedCalls.push({
              ...call,
              input: JSON.parse(call.input as string),
            });
          } catch {
            parseErrors.set(
              call.id,
              `Invalid JSON arguments for ${call.name}. Re-emit the tool call with a valid JSON object.`,
            );
          }
        }

        const executed = await executeToolCalls(
          parsedCalls,
          options.runTool,
          events,
        );

        // 按原始 call_id 顺序追加 function_call_output。
        for (const call of toolCalls) {
          const parseError = parseErrors.get(call.id);
          const matched = executed.find((result) => result.id === call.id);
          const output =
            parseError ??
            matched?.output ??
            `Tool ${call.name} did not return a result.`;

          if (parseError) {
            events.toolStart?.(call);
            events.tool?.({
              ...call,
              input: call.input,
              output: parseError,
              isError: true,
            });
          }

          input.push({
            type: "function_call_output",
            call_id: call.id,
            output,
          });
        }
      }

      return { text: finalText, inputTokens, outputTokens };
    },
  };
}

/** 按厂商名称创建对应的模型 Provider。 */
export function createProvider(
  name: ProviderName,
  deps?: ProviderDeps,
): Provider {
  return name === "anthropic" ? anthropic(deps) : openai(deps);
}

// 任意模型 id（包括 /model 临时输入的、不在价格表里的）都能查价格；
// 查不到返回 null，由上层显示“未定价”，绝不瞎猜。
export function findModel(
  provider: Provider,
  modelId: string,
): ModelInfo | undefined {
  return provider.models.find((m) => m.id === modelId);
}
