import { describe, expect, it, vi } from "vitest";

import type { Provider, StreamEvents } from "./providers";
import { research } from "./research";
import { Session } from "./session";

interface ModelCall {
  model: string;
  system: string;
  user: string;
}

interface ScriptOptions {
  planResponses?: string[];
  answer?: string;
}

function planJson(slugs: string[], searches: string[] = []) {
  return JSON.stringify({ policySlugs: slugs, searches });
}

function createScriptedProvider(options: ScriptOptions = {}) {
  const calls: ModelCall[] = [];
  const spend: Array<{
    model: string;
    inputTokens: number;
    outputTokens: number;
  }> = [];
  let planIndex = 0;

  const answer =
    options.answer ??
    "Support agents can refund up to $200 per order [1].\n\nSources:\n[1] Customer refunds";

  const stream = vi.fn(async (request, events: StreamEvents = {}) => {
    const system = request.system;
    const user = request.messages[0]?.content ?? "";
    calls.push({ model: request.model, system, user });

    let text = "ok";

    if (system.includes("research planner")) {
      text =
        options.planResponses?.[planIndex] ?? planJson(["customer-refunds"]);
      planIndex += 1;
    } else if (system.includes("extract only facts")) {
      const sourceId = user.match(/Source \[(\d+)\]/)?.[1] ?? "?";
      text = `- Relevant fact for source ${sourceId} [${sourceId}].`;
    } else if (system.includes("research writer")) {
      text = answer;
      events.text?.(answer);
    }

    return { text, inputTokens: 10, outputTokens: 5 };
  });

  const provider = {
    name: "anthropic" as const,
    defaultModel: "small-model",
    models: [],
    stream,
  } satisfies Provider;

  return {
    provider,
    calls,
    spend,
    async run(question = "What is the refund limit?") {
      const steps: string[] = [];
      const textChunks: string[] = [];

      const result = await research(
        question,
        provider,
        {
          step: (message) => steps.push(message),
          text: (chunk) => textChunks.push(chunk),
          spend: (model, usage) => spend.push({ model, ...usage }),
        },
        {
          smallModel: "small-model",
          largeModel: "large-model",
          braveApiKey: "",
          serpApiKey: "",
        },
      );

      return { result, steps, text: textChunks.join("") };
    },
  };
}

describe("research chain", () => {
  it("runs plan, extraction per source, and writing with stable source IDs", async () => {
    const script = createScriptedProvider({
      planResponses: [planJson(["customer-refunds", "support-response-times"])],
    });

    const { result, steps, text } = await script.run();

    expect(steps).toEqual([
      "正在选择资料源",
      "正在读取 2 份资料",
      "正在提取要点",
      "正在写答案",
    ]);

    expect(script.calls).toHaveLength(4);
    expect(script.calls[0]?.model).toBe("small-model");
    expect(script.calls[0]?.system).toContain("research planner");

    expect(script.calls[1]?.model).toBe("large-model");
    expect(script.calls[1]?.user).toContain("Source [1]");
    expect(script.calls[1]?.user).toContain("Customer refunds");

    expect(script.calls[2]?.model).toBe("large-model");
    expect(script.calls[2]?.user).toContain("Source [2]");

    const writerCall = script.calls[3];
    expect(writerCall?.model).toBe("large-model");
    expect(writerCall?.system).toContain("research writer");
    expect(writerCall?.user).toContain("### Source [1] Customer refunds");
    expect(writerCall?.user).toContain("[1] Customer refunds");

    expect(result.sources.map((source) => source.id)).toEqual([1, 2]);
    expect(result.answer).toContain("[1]");
    expect(result.answer).toContain("Customer refunds");
    expect(text).toContain("200");

    expect(script.spend).toHaveLength(4);
    expect(script.spend.map((item) => item.model)).toEqual([
      "small-model",
      "large-model",
      "large-model",
      "large-model",
    ]);
  });

  it("retries once when planner JSON is invalid and sends the previous error/output", async () => {
    const script = createScriptedProvider({
      planResponses: ["NOT_JSON_PLAN", planJson(["customer-refunds"])],
    });

    const { result } = await script.run();

    expect(script.calls).toHaveLength(4);
    expect(script.calls[0]?.model).toBe("small-model");
    expect(script.calls[1]?.user).toContain("NOT_JSON_PLAN");
    expect(script.calls[1]?.user).toContain("not valid JSON");
    expect(result.sources).toHaveLength(1);
    expect(script.spend).toHaveLength(4);
  });

  it("throws with raw model output when the retry still returns invalid JSON", async () => {
    const script = createScriptedProvider({
      planResponses: ["BROKEN_PLAN", "STILL_BROKEN_PLAN"],
    });

    await expect(script.run()).rejects.toThrow(/STILL_BROKEN_PLAN/);
    expect(script.calls).toHaveLength(2);
    expect(script.spend).toHaveLength(2);
  });

  it("ignores web searches and reports missing Brave key", async () => {
    const search = vi.fn();
    const script = createScriptedProvider({
      planResponses: [planJson(["customer-refunds"], ["public refund policy"])],
    });

    const steps: string[] = [];
    await research(
      "refund limit",
      script.provider,
      { step: (message) => steps.push(message) },
      {
        smallModel: "small-model",
        largeModel: "large-model",
        braveApiKey: "",
        serpApiKey: "",
        search,
      },
    );

    expect(search).not.toHaveBeenCalled();
    expect(steps.join("\n")).toContain("未配置搜索 key");
  });

  it("Session records every research model call and writes history only after success", async () => {
    const script = createScriptedProvider();
    const session = new Session({
      provider: "anthropic",
      systemPrompt: "sys",
      providerFactory: () => script.provider,
    });

    await session.research(
      "How much can I refund?",
      {},
      {
        smallModel: "small-model",
        largeModel: "large-model",
        braveApiKey: "",
        serpApiKey: "",
      },
    );

    expect(session.turns).toHaveLength(3);
    expect(session.turns.map((turn) => turn.model)).toEqual([
      "small-model",
      "large-model",
      "large-model",
    ]);
    expect(session.messages).toHaveLength(2);
    expect(session.messages[0]?.content).toBe("How much can I refund?");
    expect(session.messages[1]?.content).toContain("[1]");
  });
});
