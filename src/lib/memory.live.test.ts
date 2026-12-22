import { describe, expect, it } from "vitest";

import { chatModel } from "./chat";
import { extractMemories } from "./memory-extraction";

const hasModelCredentials = Boolean(
  process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY,
);

describe.runIf(hasModelCredentials)("Day10 memory extraction live", () => {
  it("从一轮真实问答里提取至少一条长期事实", async () => {
    const memories = await extractMemories(
      chatModel("small"),
      {
        user: "I run the customer support team, and I strongly prefer very short answers.",
        assistant: "Got it, I will keep answers short.",
      },
      [],
    );

    expect(memories.length).toBeGreaterThan(0);
    expect(
      memories.some(
        (memory) => memory.kind === "preference" || memory.kind === "entity",
      ),
    ).toBe(true);
    expect(memories.some((memory) => memory.text.length > 10)).toBe(true);
  }, 180_000);
});
