import type { LanguageModel, UIMessage } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";

const generateTextMock = vi.fn();

vi.mock("ai", () => ({
  generateText: (...args: unknown[]) => generateTextMock(...args),
  Output: {
    object: (options: unknown) => options,
  },
}));

import {
  extractMemories,
  lastUserText,
  uiMessageText,
} from "./memory-extraction";

const model = {} as LanguageModel;

describe("extractMemories", () => {
  beforeEach(() => {
    generateTextMock.mockReset();
  });

  it("归一化模型结果并去掉已知事实和重复项", async () => {
    generateTextMock.mockResolvedValue({
      output: {
        memories: [
          { kind: "preference", text: "  The person likes short answers.  " },
          { kind: "entity", text: "The person runs support." },
          { kind: "case", text: "The person likes short answers." },
          { kind: "case", text: "Already known fact." },
        ],
      },
    });

    const result = await extractMemories(
      model,
      { user: "I run support and want short answers.", assistant: "Got it." },
      ["Already known fact."],
    );

    expect(result).toEqual([
      {
        kind: "preference",
        text: "The person likes short answers.",
      },
      { kind: "entity", text: "The person runs support." },
    ]);

    const call = generateTextMock.mock.calls[0][0] as {
      system: string;
      prompt: string;
    };
    expect(call.system).toContain("Already known fact.");
    expect(call.prompt).toContain("I run support");
  });

  it("模型没有返回记忆时得到空数组", async () => {
    generateTextMock.mockResolvedValue({ output: { memories: [] } });

    await expect(
      extractMemories(model, { user: "hi", assistant: "hello" }),
    ).resolves.toEqual([]);
  });

  it("空问答不调用模型", async () => {
    await extractMemories(model, { user: "", assistant: "hello" });
    expect(generateTextMock).not.toHaveBeenCalled();
  });
});

describe("UI message text helpers", () => {
  it("读取最后一条用户文本和助手文本", () => {
    const messages = [
      {
        id: "1",
        role: "user",
        parts: [{ type: "text", text: "First" }],
      },
      {
        id: "2",
        role: "assistant",
        parts: [{ type: "text", text: "Answer" }],
      },
      {
        id: "3",
        role: "user",
        parts: [{ type: "text", text: "Last question" }],
      },
    ] as unknown as UIMessage[];

    expect(lastUserText(messages)).toBe("Last question");
    expect(uiMessageText(messages[1])).toBe("Answer");
    expect(uiMessageText(undefined)).toBe("");
  });
});
