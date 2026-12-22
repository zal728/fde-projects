import type { ModelMessage } from "ai";
import { describe, expect, it } from "vitest";

import { chatModel } from "./chat";
import { summarize } from "./context";

const hasModelCredentials = Boolean(
  process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY,
);

describe.runIf(hasModelCredentials)("Day10 context summary live", () => {
  it("总结至少三条旧消息并保留关键编号", async () => {
    const messages: ModelMessage[] = [
      {
        role: "user",
        content: "I am following the refund case for order DAY10-4411.",
      },
      {
        role: "assistant",
        content: "Understood. What happened with that order?",
      },
      {
        role: "user",
        content:
          "Finance partner Maya approved the refund, but the customer has not received it yet.",
      },
    ];

    const summary = await summarize(chatModel("small"), messages);

    expect(summary.length).toBeGreaterThan(20);
    expect(summary).toContain("4411");
  }, 180_000);
});
