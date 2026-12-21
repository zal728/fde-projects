import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";

import { POST } from "./route";

// 不打真实模型：chatModel 换成 SDK 自带的假模型，工具集给空对象。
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
  });
});
