import type { LanguageModel } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";

const generateTextMock = vi.fn();

vi.mock("ai", () => ({
  generateText: (...args: unknown[]) => generateTextMock(...args),
}));

import { compact, fitContext, sizeOf, summarize } from "./context";

const model = {} as LanguageModel;

function userMessage(text: string) {
  return { role: "user", content: text };
}

describe("sizeOf", () => {
  it("把工具输入和工具结果也算进去", () => {
    const plain = sizeOf(userMessage("hello"));
    const withLargeToolResult = sizeOf({
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolName: "read_url",
          output: { type: "text", value: "x".repeat(2000) },
        },
      ],
    });

    expect(withLargeToolResult).toBeGreaterThan(plain);
    expect(withLargeToolResult).toBeGreaterThan(300);
  });
});

describe("fitContext", () => {
  it("预算内保持原顺序和内容", () => {
    const messages = [userMessage("one"), userMessage("two")];

    const result = fitContext(messages, 10_000);

    expect(result.dropped).toEqual([]);
    expect(result.kept).toEqual(messages);
  });

  it("超预算时保留第一条和最新消息，丢掉中间消息", () => {
    const first = userMessage("first goal");
    const middle = userMessage(`middle details ${"a".repeat(3000)}`);
    const latest = userMessage("latest question");

    const result = fitContext([first, middle, latest], 200);

    expect(result.kept).toEqual([first, latest]);
    expect(result.dropped).toEqual([middle]);
  });

  it("不会拆开工具调用和对应的工具结果", () => {
    const first = userMessage("read the page");
    const toolCall = {
      role: "assistant",
      content: [
        {
          type: "tool-call",
          toolCallId: "call-1",
          toolName: "read_url",
          input: { url: "https://example.com" },
        },
      ],
    };
    const toolResult = {
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolCallId: "call-1",
          toolName: "read_url",
          output: { type: "text", value: "b".repeat(3000) },
        },
      ],
    };
    const latest = userMessage("what did it say?");

    const result = fitContext([first, toolCall, toolResult, latest], 300);

    expect(result.kept).toEqual([first, latest]);
    expect(result.dropped).toEqual([toolCall, toolResult]);
  });
});

describe("summarize", () => {
  beforeEach(() => {
    generateTextMock.mockReset();
  });

  it("把旧消息交给小模型总结，并截断超长工具结果", async () => {
    generateTextMock.mockResolvedValue({ text: "Old conversation summary." });

    const longToolOutput = `START_ORDER_4411 ${"x".repeat(1200)} END_MARKER_SHOULD_BE_CUT`;
    const dropped = [
      userMessage("The refund case is order 4411."),
      {
        role: "tool",
        content: [
          {
            type: "tool-result",
            toolName: "read_url",
            output: { type: "text", value: longToolOutput },
          },
        ],
      },
    ];

    const summary = await summarize(model, dropped);

    expect(summary).toBe("Old conversation summary.");
    const call = generateTextMock.mock.calls[0][0] as { prompt: string };
    expect(call.prompt).toContain("4411");
    expect(call.prompt).toContain("[truncated]");
    expect(call.prompt).not.toContain("END_MARKER_SHOULD_BE_CUT");
  });

  it("没有丢弃消息时不调用模型", async () => {
    await expect(summarize(model, [])).resolves.toBe("");
    expect(generateTextMock).not.toHaveBeenCalled();
  });
});

describe("compact", () => {
  beforeEach(() => {
    generateTextMock.mockReset();
  });

  it("没有裁剪时不总结", async () => {
    const messages = [userMessage("short")];

    const result = await compact(model, messages, 10_000);

    expect(result.summary).toBe("");
    expect(result.messages).toEqual(messages);
    expect(generateTextMock).not.toHaveBeenCalled();
  });

  it("裁剪后只总结 dropped 部分", async () => {
    generateTextMock.mockResolvedValue({ text: "Compressed middle." });

    const first = userMessage("first");
    const middle = userMessage(`middle ${"m".repeat(3000)}`);
    const latest = userMessage("latest");

    const result = await compact(model, [first, middle, latest], 200);

    expect(result.messages).toEqual([first, latest]);
    expect(result.dropped).toEqual([middle]);
    expect(result.summary).toBe("Compressed middle.");

    const call = generateTextMock.mock.calls[0][0] as { prompt: string };
    expect(call.prompt).toContain("middle");
    expect(call.prompt).not.toContain("latest");
  });
});
