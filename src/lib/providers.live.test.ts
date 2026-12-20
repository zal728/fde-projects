import { describe, expect, it } from "vitest";

import { anthropic } from "./providers";
import { createToolRegistry, toolInputSchema } from "./tools";

// 这套测试真的打模型 API（默认走 DeepSeek 的 Anthropic 兼容端点），花不到 $0.01，只在 pnpm test:live 时跑。
// 没配 key 时跳过（skipped），而不是让离线测试变红。
const hasKey = Boolean(process.env.ANTHROPIC_API_KEY);
const baseUrl = process.env.ANTHROPIC_BASE_URL ?? "";
const model =
  process.env.ANTHROPIC_TEST_MODEL ??
  (baseUrl.includes("deepseek") ? "deepseek-flash" : "claude-haiku-5-5");

describe.skipIf(!hasKey)("anthropic-compatible live", () => {
  it("回答一个一词问题，并返回大于 0 的 usage", async () => {
    const provider = anthropic();
    let text = "";
    const result = await provider.stream(
      {
        model,
        system: "Answer in one word.",
        messages: [
          {
            role: "user",
            content: "What color is a clear daytime sky?",
          },
        ],
        maxTokens: 32,
      },
      {
        text: (chunk) => {
          text += chunk;
        },
      },
    );

    expect(text.toLowerCase()).toContain("blue");
    expect(result.inputTokens).toBeGreaterThan(0);
    expect(result.outputTokens).toBeGreaterThan(0);
  });

  it("uses calculator for 1234 * 5678 and returns the exact result", async () => {
    const registry = createToolRegistry({ braveApiKey: "" });
    const calculator = registry.get("calculator");
    expect(calculator).toBeDefined();

    const toolCalls: string[] = [];
    let answer = "";

    const provider = anthropic();
    const result = await provider.stream(
      {
        model,
        system:
          "You are a calculator test agent. Always use the calculator tool for arithmetic, then answer with only the numeric result.",
        messages: [
          {
            role: "user",
            content: "Compute 1234 * 5678.",
          },
        ],
        maxTokens: 512,
        tools: [
          {
            name: calculator!.name,
            description: calculator!.description,
            inputSchema: toolInputSchema(calculator!),
          },
        ],
        runTool: (name, input) => registry.execute(name, input),
      },
      {
        text: (chunk) => {
          answer += chunk;
        },
        tool: (call) => {
          toolCalls.push(call.name);
        },
      },
    );

    expect(toolCalls).toContain("calculator");
    expect(`${answer}\n${result.text}`).toContain("7006652");
  });
});
