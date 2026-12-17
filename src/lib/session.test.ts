import { describe, expect, it } from "vitest";
import { Session } from "./session";
import type { Provider, TokenUsage } from "./providers";

interface FakeOptions {
  answer?: string;
  usage?: TokenUsage;
  failFirst?: boolean;
}

function fakeProvider(name: "anthropic" | "openai", options: FakeOptions = {}) {
  const calls: Array<{ model: string; messages: unknown[] }> = [];
  let hasFailed = false;

  const provider: Provider = {
    name,
    defaultModel: `${name}-default`,
    models: [
      {
        id: `${name}-default`,
        label: "默认（贵）",
        inputPricePerMTok: 1,
        outputPricePerMTok: 2,
        acceptsTemperature: false,
      },
      {
        id: `${name}-cheap`,
        label: "便宜",
        inputPricePerMTok: 0.1,
        outputPricePerMTok: 0.5,
        acceptsTemperature: false,
      },
    ],
    async stream(request, onText) {
      calls.push({ model: request.model, messages: request.messages });
      if (options.failFirst && !hasFailed) {
        hasFailed = true;
        throw new Error("network down");
      }
      const text = options.answer ?? "ok";
      onText(text);
      return options.usage ?? { inputTokens: 100, outputTokens: 50 };
    },
  };

  return { provider, calls };
}

function makeSession(
  fakes: Record<"anthropic" | "openai", ReturnType<typeof fakeProvider>>,
  initial: "anthropic" | "openai" = "anthropic",
) {
  return new Session({
    provider: initial,
    systemPrompt: "sys",
    providerFactory: (n) => fakes[n].provider,
  });
}

describe("Session 对话历史", () => {
  it("第二轮请求带着第一轮的完整问答", async () => {
    const fakes = {
      anthropic: fakeProvider("anthropic"),
      openai: fakeProvider("openai"),
    };
    const session = makeSession(fakes);

    await session.send("第一句", () => {});
    await session.send("第二句", () => {});

    const secondRequest = fakes.anthropic.calls[1];
    // 发请求时 = 第一轮的一问一答（2 条）+ 本次提问（1 条）。
    expect(secondRequest.messages).toHaveLength(3);
    expect(secondRequest.messages[0]).toMatchObject({
      role: "user",
      content: "第一句",
    });
    expect(secondRequest.messages[1]).toMatchObject({
      role: "assistant",
      content: "ok",
    });
    expect(secondRequest.messages[2]).toMatchObject({
      role: "user",
      content: "第二句",
    });
    // 回复成功后，第二轮问答才落库，历史变成 4 条。
    expect(session.messages).toHaveLength(4);
  });
});

describe("Session 花费", () => {
  it("按回答那一轮的模型价格分别计价", async () => {
    const fakes = {
      anthropic: fakeProvider("anthropic", {
        usage: { inputTokens: 100, outputTokens: 50 },
      }),
      openai: fakeProvider("openai"),
    };
    const session = makeSession(fakes);

    await session.send("一句", () => {});
    // 100/1e6*$1 + 50/1e6*$2 = $0.0002
    expect(session.cost().dollars).toBeCloseTo(0.0002, 10);

    // 切到价格表外的模型，这一轮只报 token 和模型名，不猜钱。
    session.use(undefined, "some-future-model-999");
    await session.send("再来", () => {});
    const report = session.cost();
    expect(report.inputTokens).toBe(200);
    expect(report.outputTokens).toBe(100);
    expect(report.pricedTurns).toBe(1);
    expect(report.unpriced).toContain("anthropic/some-future-model-999");
    // 金额仍然只含能计价的第一轮，不因为有未定价轮而清零。
    expect(report.dollars).toBeCloseTo(0.0002, 10);
  });
});

describe("Session 失败轮", () => {
  it("调用失败时不写历史、不记 turn，下一轮照常", async () => {
    const fakes = {
      anthropic: fakeProvider("anthropic", { failFirst: true }),
      openai: fakeProvider("openai"),
    };
    const session = makeSession(fakes);

    await expect(session.send("会失败的一句", () => {})).rejects.toThrow(
      "network down",
    );
    expect(session.messages).toHaveLength(0);
    expect(session.turns).toHaveLength(0);

    await session.send("成功的一句", () => {});
    expect(session.messages).toHaveLength(2);
    // 第二次请求只包含它自己，失败那句没混进上下文。
    expect(fakes.anthropic.calls[1].messages).toHaveLength(1);
  });
});

describe("Session 中途切厂商", () => {
  it("切到 openai 后沿用同一段对话历史", async () => {
    const fakes = {
      anthropic: fakeProvider("anthropic", { answer: "我是克劳德" }),
      openai: fakeProvider("openai", { answer: "我是GPT" }),
    };
    const session = makeSession(fakes);

    await session.send("在吗", () => {});
    session.use("openai", "gpt-5.4-mini");
    await session.send("换家后还记得吗", () => {});

    expect(fakes.openai.calls).toHaveLength(1);
    expect(fakes.openai.calls[0].model).toBe("gpt-5.4-mini");
    // openai 收到的历史里有 anthropic 那一轮。
    expect(fakes.openai.calls[0].messages).toHaveLength(3);
    expect(fakes.openai.calls[0].messages[1]).toMatchObject({
      role: "assistant",
      content: "我是克劳德",
    });
    expect(session.messages).toHaveLength(4);
  });
});
