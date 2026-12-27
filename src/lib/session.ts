// 一次终端聊天的全部状态：当前厂商/模型、系统提示词、对话历史、每轮用量与花费。
// CLI 只是套在它外面的一层薄循环，所以会话逻辑可以脱离终端单独测试。
import {
  createProvider,
  findModel,
  type ChatMessage,
  type Effort,
  type Provider,
  type ProviderName,
  type TokenUsage,
} from "./providers";

/** 一轮对话的消息、token、费用和时间记录。 */
export interface TurnRecord extends TokenUsage {
  provider: ProviderName;
  model: string;
}

/** 创建会话时的模型、系统提示词和工具等初始设置。 */
export interface SessionSettings {
  maxTokens: number;
  effort?: Effort;
  temperature?: number;
}

/** 汇总后的 token、费用和未定价模型列表。 */
export interface CostReport {
  inputTokens: number;
  outputTokens: number;
  // 只累加“查得到价格”的轮次；有未定价轮次时，这个数只是部分金额。
  dollars: number;
  pricedTurns: number;
  unpriced: string[];
}

/** Session 的可注入依赖。 */
export interface SessionOptions {
  provider: ProviderName;
  model?: string;
  systemPrompt: string;
  settings?: Partial<SessionSettings>;
  // 测试用：注入假厂商。生产不传，走 createProvider。
  providerFactory?: (name: ProviderName) => Provider;
}

/** 默认使用真实模型 SDK 创建 Provider。 */
const defaultFactory = (name: ProviderName): Provider => createProvider(name);

/** 终端会话状态中心，负责历史、模型切换、用量、工具和研究链。 */
export class Session {
  providerName: ProviderName;
  model: string;
  systemPrompt: string;
  messages: ChatMessage[] = [];
  turns: TurnRecord[] = [];
  settings: SessionSettings;

  private factory: (name: ProviderName) => Provider;
  private providers = new Map<ProviderName, Provider>();

  /** 创建并初始化当前对象。 */
  constructor(options: SessionOptions) {
    this.factory = options.providerFactory ?? defaultFactory;
    this.providerName = options.provider;
    this.model = options.model ?? this.currentProvider.defaultModel;
    this.systemPrompt = options.systemPrompt;
    this.settings = { maxTokens: 1024, ...options.settings };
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

  /** 更新系统提示词。 */
  setSystem(text: string): void {
    this.systemPrompt = text;
  }

  /** 发送一轮普通对话；只有整轮成功后才把问答写入历史。 */
  async send(
    text: string,
    onText: (chunk: string) => void,
  ): Promise<TurnRecord> {
    // 先拼出本次请求要发的消息（历史 + 这一句），但先不写进 this.messages。
    const requestMessages: ChatMessage[] = [
      ...this.messages,
      { role: "user", content: text },
    ];

    let answer = "";
    const usage = await this.currentProvider.stream(
      {
        model: this.model,
        system: this.systemPrompt,
        messages: requestMessages,
        maxTokens: this.settings.maxTokens,
        effort: this.settings.effort,
        temperature: this.settings.temperature,
      },
      (chunk) => {
        answer += chunk;
        onText(chunk);
      },
    );

    // 能走到这里说明调用成功，这一轮（问 + 答）才正式进历史。
    // 上面一旦 throw，这两行不执行，失败轮不会污染上下文。
    this.messages.push({ role: "user", content: text });
    this.messages.push({ role: "assistant", content: answer });

    const turn: TurnRecord = {
      provider: this.providerName,
      model: this.model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    };
    this.turns.push(turn);
    return turn;
  }

  /** 汇总当前会话的 token 和估算费用。 */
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
