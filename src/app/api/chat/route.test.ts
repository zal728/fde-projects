import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";

const afterState = vi.hoisted(() => ({
  callback: undefined as undefined | (() => unknown),
}));

const visitorMock = vi.fn();
const listMemoriesMock = vi.fn();
const rememberMock = vi.fn();
const compactMock = vi.fn();
const extractMemoriesMock = vi.fn();

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: (callback: () => unknown) => {
      afterState.callback = callback;
    },
  };
});

vi.mock("@/lib/visitor", () => ({
  visitorId: () => visitorMock(),
}));

vi.mock("@/lib/memory", () => ({
  memoryKinds: ["preference", "entity", "case"],
  listMemories: (...args: unknown[]) => listMemoriesMock(...args),
  remember: (...args: unknown[]) => rememberMock(...args),
  memoryNote: (memories: Array<{ text: string }>) =>
    memories.length
      ? `Known memory:\n${memories.map((item) => `- ${item.text}`).join("\n")}`
      : "",
}));

vi.mock("@/lib/context", () => ({
  compact: (...args: unknown[]) => compactMock(...args),
}));

vi.mock("@/lib/memory-extraction", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/memory-extraction")>();
  return {
    ...actual,
    extractMemories: (...args: unknown[]) => extractMemoriesMock(...args),
  };
});

vi.mock("@/lib/chat", () => ({
  chatModel: () =>
    new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: "text-start", id: "text-1" },
            { type: "text-delta", id: "text-1", delta: "Hello from mock" },
            { type: "text-end", id: "text-1" },
            {
              type: "finish",
              finishReason: { unified: "stop", raw: undefined },
              logprobs: undefined,
              usage: {
                inputTokens: {
                  total: 3,
                  noCache: 3,
                  cacheRead: undefined,
                  cacheWrite: undefined,
                },
                outputTokens: { total: 4, text: 4, reasoning: undefined },
              },
            },
          ],
        }),
      }),
    }),
  chatTools: () => ({}),
}));

import { POST } from "./route";

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const validMessage = {
  id: "m1",
  role: "user",
  parts: [{ type: "text", text: "hi" }],
};

describe("POST /api/chat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    afterState.callback = undefined;
    visitorMock.mockResolvedValue("visitor-1");
    listMemoriesMock.mockResolvedValue([]);
    rememberMock.mockResolvedValue(undefined);
    extractMemoriesMock.mockResolvedValue([]);
    compactMock.mockImplementation(
      async (_model: unknown, messages: unknown) => ({
        messages,
        summary: "",
        dropped: [],
      }),
    );
  });

  it("缺少 id 的信封返回 400", async () => {
    const response = await POST(jsonRequest({ messages: [validMessage] }));
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toContain("id");
  });

  it("消息没有 parts 返回 400", async () => {
    const response = await POST(
      jsonRequest({
        id: "chat-1",
        messages: [{ id: "m1", role: "user" }],
      }),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBeTruthy();
  });

  it("合法请求返回 UI 消息流，内容里有模型文本增量", async () => {
    const response = await POST(
      jsonRequest({ id: "chat-1", messages: [validMessage] }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");

    const text = await response.text();
    expect(text).toContain("Hello from mock");
    expect(listMemoriesMock).toHaveBeenCalledWith("visitor-1");
    expect(compactMock).toHaveBeenCalled();
  });

  it("回复结束后异步提取并保存新记忆", async () => {
    listMemoriesMock.mockResolvedValue([
      {
        id: "memory-1",
        kind: "preference",
        text: "Already known.",
      },
    ]);
    extractMemoriesMock.mockResolvedValue([
      {
        kind: "preference",
        text: "The person prefers short answers.",
      },
    ]);

    const response = await POST(
      jsonRequest({
        id: "chat-memory",
        messages: [
          {
            id: "user-1",
            role: "user",
            parts: [
              {
                type: "text",
                text: "I prefer short answers and I run support.",
              },
            ],
          },
        ],
      }),
    );

    await response.text();
    await Promise.resolve();

    expect(afterState.callback).toBeTypeOf("function");
    await afterState.callback?.();

    expect(extractMemoriesMock).toHaveBeenCalledWith(
      expect.anything(),
      {
        user: "I prefer short answers and I run support.",
        assistant: "Hello from mock",
      },
      [
        {
          id: "memory-1",
          kind: "preference",
          text: "Already known.",
        },
      ],
    );
    expect(rememberMock).toHaveBeenCalledWith(
      "visitor-1",
      "preference",
      "The person prefers short answers.",
    );
  });

  it("匿名请求不读取或保存记忆", async () => {
    visitorMock.mockResolvedValue(undefined);

    const response = await POST(
      jsonRequest({ id: "chat-anon", messages: [validMessage] }),
    );
    await response.text();

    expect(response.status).toBe(200);
    expect(listMemoriesMock).not.toHaveBeenCalled();
    expect(afterState.callback).toBeUndefined();
  });
});
