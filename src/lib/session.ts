// 一次终端聊天的全部状态：当前厂商/模型、系统提示词、对话历史、每轮用量与花费。
// CLI 只是套在它外面的一层薄循环，所以会话逻辑可以脱离终端单独测试。
import {
  createProvider,
  findModel,
  type ChatMessage,
  type Effort,
  type Provider,
  type ProviderName,
  type StreamEvents,
  type TokenUsage,
  type ToolDeclaration,
} from "./providers";
import {
  research as runResearch,
  type ResearchEvents,
  type ResearchOptions,
  type ResearchResult,
} from "./research";
import { toolInputSchema, ToolRegistry } from "./tools";

export interface TurnRecord extends TokenUsage {
  provider: ProviderName;
  model: string;
}

export interface SessionSettings {
  maxTokens: number;
  effort?: Effort;
  temperature?: number;
  maxToolRounds?: number;
}

export interface CostReport {
  inputTokens: number;
  outputTokens: number;
  // 只累加“查得到价格”的轮次；有未定价轮次时，这个数只是部分金额。
  dollars: number;
  pricedTurns: number;
  unpriced: string[];
}

export interface SessionOptions {
  provider: ProviderName;
  model?: string;
  systemPrompt: string;
  settings?: Partial<SessionSettings>;
  toolRegistry?: ToolRegistry;
  // 测试用：注入假厂商。生产不传，走 createProvider。
  providerFactory?: (name: ProviderName) => Provider;
}

export type SessionSendEvents = StreamEvents;
export type SendEvents = ((chunk: string) => void) | SessionSendEvents;

const defaultFactory = (name: ProviderName): Provider => createProvider(name);

export class Session {
  providerName: ProviderName;
  model: string;
  systemPrompt: string;
  messages: ChatMessage[] = [];
  turns: TurnRecord[] = [];
  settings: SessionSettings;
  toolRegistry?: ToolRegistry;

  private factory: (name: ProviderName) => Provider;
  private providers = new Map<ProviderName, Provider>();

  constructor(options: SessionOptions) {
    this.factory = options.providerFactory ?? defaultFactory;
    this.providerName = options.provider;
    this.model = options.model ?? this.currentProvider.defaultModel;
    this.systemPrompt = options.systemPrompt;
    this.toolRegistry = options.toolRegistry;
    this.settings = {
      maxTokens: 1024,
      maxToolRounds: 8,
      ...options.settings,
    };
    this.providers.set(this.providerName, this.factory(this.providerName));
  }

  private get currentProvider(): Provider {
    const existing = this.providers.get(this.providerName);
    if (existing) return existing;
    const created = this.factory(this.providerName);
    this.providers.set(this.providerName, created);
    return created;
  }

  // 切换厂商/模型，参数都可省：
  //   use()                          什么都不改
  //   use(undefined, "model-id")     只换当前厂商的模型（允许价格表外的 id）
  //   use("openai")                  换厂商，用它的默认模型
  //   use("openai", "gpt-x")         换厂商并指定模型
  use(
    providerName?: ProviderName,
    model?: string,
  ): { provider: ProviderName; model: string } {
    if (providerName && providerName !== this.providerName) {
      this.providerName = providerName;
      this.model = model ?? this.currentProvider.defaultModel;
    } else if (model) {
      this.model = model;
    }
    return { provider: this.providerName, model: this.model };
  }

  setSystem(text: string): void {
    this.systemPrompt = text;
  }

  /** 记录一次模型用量；后面的研究链也可以用它记录子任务花费。 */
  record(
    model: string,
    usage: TokenUsage,
    providerName: ProviderName = this.providerName,
  ): TurnRecord {
    const turn: TurnRecord = {
      provider: providerName,
      model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    };
    this.turns.push(turn);
    return turn;
  }

  private buildToolDeclarations(): ToolDeclaration[] | undefined {
    if (!this.toolRegistry) return undefined;

    const tools = this.toolRegistry.getAll();
    if (tools.length === 0) return undefined;

    return tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: toolInputSchema(tool),
    }));
  }

  async send(text: string, events: SendEvents = {}): Promise<TurnRecord> {
    const streamEvents: SessionSendEvents =
      typeof events === "function" ? { text: events } : events;

    // 先拼出本次请求要发的消息（历史 + 这一句），但先不写进 this.messages。
    const requestMessages: ChatMessage[] = [
      ...this.messages,
      { role: "user", content: text },
    ];

    const result = await this.currentProvider.stream(
      {
        model: this.model,
        system: this.systemPrompt,
        messages: requestMessages,
        maxTokens: this.settings.maxTokens,
        effort: this.settings.effort,
        temperature: this.settings.temperature,
        maxToolRounds: this.settings.maxToolRounds,
        tools: this.buildToolDeclarations(),
        runTool: this.toolRegistry
          ? (name, input) => this.toolRegistry!.execute(name, input)
          : undefined,
      },
      streamEvents,
    );

    // 能走到这里说明整轮（包括工具往返和模型恢复）成功，这一问一答才进历史。
    // provider 最终 throw 时，这两行不执行，失败轮不会污染上下文。
    this.messages.push({ role: "user", content: text });
    this.messages.push({ role: "assistant", content: result.text });

    return this.record(this.model, result, this.providerName);
  }

  /**
   * 跑 Day 7 多步研究链。每次模型调用都通过 record 计入 /cost；
   * 只有整条链成功并拿到最终答案后，才写入用户问题和答案。
   */
  async research(
    question: string,
    events: ResearchEvents = {},
    options: ResearchOptions = {},
  ): Promise<ResearchResult> {
    const provider = this.currentProvider;

    const result = await runResearch(
      question,
      provider,
      {
        ...events,
        spend: (model, usage) => {
          this.record(model, usage, this.providerName);
          events.spend?.(model, usage);
        },
      },
      options,
    );

    this.messages.push({ role: "user", content: question });
    this.messages.push({ role: "assistant", content: result.answer });

    return result;
  }

  cost(): CostReport {
    let inputTokens = 0;
    let outputTokens = 0;
    let dollars = 0;
    let pricedTurns = 0;
    const unpriced = new Set<string>();

    for (const turn of this.turns) {
      inputTokens += turn.inputTokens;
      outputTokens += turn.outputTokens;

      const provider = this.providers.get(turn.provider);
      const info = provider ? findModel(provider, turn.model) : undefined;
      const inPrice = info?.inputPricePerMTok;
      const outPrice = info?.outputPricePerMTok;

      if (inPrice != null && outPrice != null) {
        dollars +=
          (turn.inputTokens / 1_000_000) * inPrice +
          (turn.outputTokens / 1_000_000) * outPrice;
        pricedTurns += 1;
      } else {
        // 价格表没有（可能是 /model 临时输入的 id）：报名字，不猜价。
        unpriced.add(`${turn.provider}/${turn.model}`);
      }
    }

    return {
      inputTokens,
      outputTokens,
      dollars,
      pricedTurns,
      unpriced: [...unpriced],
    };
  }
}
