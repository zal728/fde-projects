import { describe, expect, it } from "vitest";

import { anthropic } from "./providers";
import { research } from "./research";

const hasKey = Boolean(process.env.ANTHROPIC_API_KEY);
const baseUrl = process.env.ANTHROPIC_BASE_URL ?? "";
const model =
  process.env.ANTHROPIC_TEST_MODEL ??
  (baseUrl.includes("deepseek") ? "deepseek-flash" : "claude-haiku-5-5");

describe.skipIf(!hasKey)("research chain live", () => {
  it("answers the refund question from customer-refunds with citations", async () => {
    const steps: string[] = [];
    let answer = "";

    const result = await research(
      "How much can a support agent refund without approval, and when does a refund need the support lead?",
      anthropic(),
      {
        step: (message) => steps.push(message),
        text: (chunk) => {
          answer += chunk;
        },
      },
      {
        smallModel: model,
        largeModel: model,
        braveApiKey: "",
      },
    );

    expect(steps).toContain("正在写答案");
    expect(result.sources[0]?.title).toContain("Customer refunds");
    expect(answer).toContain("200");
    expect(answer).toContain("300");
    expect(answer).toMatch(/\[1\]/);
  });
});
