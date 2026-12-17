import { describe, expect, it } from "vitest";
import { anthropic } from "./providers";

// 这套测试真的打模型 API（默认走 DeepSeek 的 Anthropic 兼容端点），花不到 $0.01，只在 pnpm test:live 时跑。
// 没配 key 时跳过（skipped），而不是让离线测试变红。
const hasKey = Boolean(process.env.ANTHROPIC_API_KEY);

describe.skipIf(!hasKey)("anthropic-compatible live", () => {
  it("回答一个一词问题，并返回大于 0 的 usage", async () => {
    const provider = anthropic();
    let text = "";
    const usage = await provider.stream(
      {
        model: "deepseek-flash",
        system: "Answer in one word.",
        messages: [
          {
            role: "user",
            content: "What color is a clear daytime sky?",
          },
        ],
        maxTokens: 32,
      },
      (chunk) => {
        text += chunk;
      },
    );

    expect(text.toLowerCase()).toContain("blue");
    expect(usage.inputTokens).toBeGreaterThan(0);
    expect(usage.outputTokens).toBeGreaterThan(0);
  });
});
