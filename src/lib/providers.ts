// 两家模型厂商的统一适配层。
// 对上（session / cli）只暴露 Provider 这一个形状；
// 对下分别调用 Anthropic 和 OpenAI 的 SDK，把字段名差异关在这个文件里。
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

export type ProviderName = "anthropic" | "openai";
export type Effort = "low" | "medium" | "high";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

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

export interface CompletionOptions {
  model: string;
  system: string;
  messages: ChatMessage[];
  maxTokens: number;
  effort?: Effort;
  temperature?: number;
  stopSequences?: string[];
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface Provider {
  name: ProviderName;
  models: ModelInfo[];
  defaultModel: string;
  stream(
    options: CompletionOptions,
    onText: (chunk: string) => void,
  ): Promise<TokenUsage>;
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

export interface ProviderDeps {
  // 只有测试会注入：假 fetch 和假 key。生产环境不传，SDK 自己读环境变量。
  fetch?: typeof fetch;
  apiKey?: string;
}

export function anthropic(deps: ProviderDeps = {}): Provider {
  // 第一次真正发请求时才 new SDK。这样切到一个没配 key 的厂商，
  // 不会在“切换”那一刻炸，而是在发消息时被 session 的 try/catch 接住并提示。
  let client: Anthropic | null = null;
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

    async stream(options, onText) {
      const sdk = getClient();

      // temperature 按模型能力发送：DeepSeek 兼容端点支持（0~2），
      // 而 Claude 5.x 会拒绝，只有模型表标 true 才放进请求体。
      const modelInfo = ANTHROPIC_MODELS.find((m) => m.id === options.model);
      const sendTemperature =
        options.temperature !== undefined &&
        modelInfo?.acceptsTemperature === true;

      const params: Anthropic.MessageCreateParamsStreaming = {
        model: options.model,
        system: options.system,
        messages: options.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        max_tokens: options.maxTokens,
        ...(sendTemperature ? { temperature: options.temperature } : {}),
        // 思考强度用 effort；DeepSeek 兼容端点也认 output_config.effort。
        ...(options.effort
          ? { output_config: { effort: options.effort } }
          : {}),
        ...(options.stopSequences?.length
          ? { stop_sequences: options.stopSequences }
          : {}),
        stream: true,
      };

      const stream = sdk.messages.stream(params);
      // 每来一小段文字就回调，终端据此逐字打印。
      stream.on("text", (chunk) => onText(chunk));

      // 等整条回复结束，finalMessage 里有合并好的 usage。
      const finalMessage = await stream.finalMessage();
      return {
        inputTokens: finalMessage.usage.input_tokens,
        outputTokens: finalMessage.usage.output_tokens,
      };
    },
  };
}

export function openai(deps: ProviderDeps = {}): Provider {
  let client: OpenAI | null = null;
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

    async stream(options, onText) {
      const sdk = getClient();

      // 只有模型表明确支持 temperature 才发送；这一代 reasoning 模型发了会 400。
      // 价格表外的未知模型查不到能力标记，保守起见也不发。
      const modelInfo = OPENAI_MODELS.find((m) => m.id === options.model);
      const sendTemperature =
        options.temperature !== undefined &&
        modelInfo?.acceptsTemperature === true;

      const stream = await sdk.responses.create({
        model: options.model,
        // OpenAI 把系统提示词放在 instructions，而不是 messages 里的 system 角色。
        instructions: options.system,
        input: options.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        max_output_tokens: options.maxTokens,
        ...(options.effort ? { reasoning: { effort: options.effort } } : {}),
        ...(sendTemperature ? { temperature: options.temperature } : {}),
        ...(options.stopSequences?.length
          ? { stop: options.stopSequences }
          : {}),
        stream: true,
      });

      let usage: TokenUsage = { inputTokens: 0, outputTokens: 0 };

      for await (const event of stream) {
        if (event.type === "response.output_text.delta") {
          onText(event.delta);
        } else if (
          event.type === "response.completed" ||
          event.type === "response.incomplete"
        ) {
          // completed = 正常结束；incomplete = 被 max_output_tokens 截断，
          // 两种情况 response.usage 都在，都要计费。
          const u = event.response.usage;
          usage = {
            inputTokens: u?.input_tokens ?? 0,
            outputTokens: u?.output_tokens ?? 0,
          };
        } else if (event.type === "response.failed") {
          throw new Error(
            event.response.error?.message ?? "OpenAI response failed",
          );
        }
      }

      return usage;
    },
  };
}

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
