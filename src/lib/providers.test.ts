import { describe, expect, it, vi } from "vitest";
import { anthropic, openai } from "./providers";

// 把若干 SSE 事件拼成一段文本流，假装是服务器返回的。
function sse(events: Array<{ event: string; data: unknown }>) {
  const body = events
    .map((e) => `event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`)
    .join("");
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

const baseOptions = {
  model: "test-model",
  system: "你是 WorkBot",
  messages: [{ role: "user" as const, content: "你好" }],
  maxTokens: 256,
};

describe("anthropic provider", () => {
  it("按顺序吐出文字块，从最终消息拿到 usage，请求体字段正确", async () => {
    let requestBody: Record<string, unknown> = {};
    const fakeFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      requestBody = JSON.parse(init!.body as string) as Record<string, unknown>;
      return sse([
        {
          event: "message_start",
          data: {
            type: "message_start",
            message: {
              id: "msg_1",
              type: "message",
              role: "assistant",
              content: [],
              model: "test-model",
              stop_reason: null,
              stop_sequence: null,
              usage: { input_tokens: 358, output_tokens: 1 },
            },
          },
        },
        {
          event: "content_block_start",
          data: {
            type: "content_block_start",
            index: 0,
            content_block: { type: "text", text: "" },
          },
        },
        {
          event: "content_block_delta",
          data: {
            type: "content_block_delta",
            index: 0,
            delta: { type: "text_delta", text: "你好" },
          },
        },
        {
          event: "content_block_delta",
          data: {
            type: "content_block_delta",
            index: 0,
            delta: { type: "text_delta", text: "，在的" },
          },
        },
        {
          event: "content_block_stop",
          data: { type: "content_block_stop", index: 0 },
        },
        {
          event: "message_delta",
          data: {
            type: "message_delta",
            delta: { stop_reason: "end_turn", stop_sequence: null },
            usage: { output_tokens: 114 },
          },
        },
        { event: "message_stop", data: { type: "message_stop" } },
      ]);
    });

    const provider = anthropic({
      fetch: fakeFetch as unknown as typeof fetch,
      apiKey: "test-key",
    });
    const chunks: string[] = [];
    const result = await provider.stream(
      { ...baseOptions, effort: "low", temperature: 0.9 },
      { text: (t) => chunks.push(t) },
    );

    expect(chunks.join("")).toBe("你好，在的");
    expect(result).toEqual({
      inputTokens: 358,
      outputTokens: 114,
      text: "你好，在的",
    });

    expect(requestBody.model).toBe("test-model");
    expect(requestBody.system).toBe("你是 WorkBot");
    expect(requestBody.messages).toEqual([{ role: "user", content: "你好" }]);
    expect(requestBody.max_tokens).toBe(256);
    expect(requestBody.output_config).toEqual({ effort: "low" });
    expect(requestBody.stream).toBe(true);
    // 价格表里的 Claude 模型标记为不接受 temperature，我们不发这个字段。
    expect("temperature" in requestBody).toBe(false);
  });

  it("DeepSeek 模型按能力发送 temperature", async () => {
    let requestBody: Record<string, unknown> = {};
    const fakeFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      requestBody = JSON.parse(init!.body as string) as Record<string, unknown>;
      return sse([
        {
          event: "message_start",
          data: {
            type: "message_start",
            message: {
              id: "msg_2",
              type: "message",
              role: "assistant",
              content: [],
              model: "deepseek-flash",
              stop_reason: null,
              stop_sequence: null,
              usage: { input_tokens: 10, output_tokens: 1 },
            },
          },
        },
        {
          event: "content_block_start",
          data: {
            type: "content_block_start",
            index: 0,
            content_block: { type: "text", text: "" },
          },
        },
        {
          event: "content_block_delta",
          data: {
            type: "content_block_delta",
            index: 0,
            delta: { type: "text_delta", text: "ok" },
          },
        },
        {
          event: "content_block_stop",
          data: { type: "content_block_stop", index: 0 },
        },
        {
          event: "message_delta",
          data: {
            type: "message_delta",
            delta: { stop_reason: "end_turn", stop_sequence: null },
            usage: { output_tokens: 2 },
          },
        },
        { event: "message_stop", data: { type: "message_stop" } },
      ]);
    });

    const provider = anthropic({
      fetch: fakeFetch as unknown as typeof fetch,
      apiKey: "test-key",
    });
    await provider.stream(
      { ...baseOptions, model: "deepseek-flash", temperature: 0.8 },
      {},
    );
    expect(requestBody.temperature).toBe(0.8);
  });
});

describe("openai provider", () => {
  it("按顺序吐出 delta，从 completed 事件拿 usage，请求体用 Responses 字段名", async () => {
    let requestBody: Record<string, unknown> = {};
    const fakeFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      requestBody = JSON.parse(init!.body as string) as Record<string, unknown>;
      return sse([
        {
          event: "response.created",
          data: {
            type: "response.created",
            response: {
              id: "resp_1",
              object: "response",
              status: "in_progress",
            },
          },
        },
        {
          event: "response.output_text.delta",
          data: {
            type: "response.output_text.delta",
            delta: "Hello",
            output_index: 0,
            content_index: 0,
          },
        },
        {
          event: "response.output_text.delta",
          data: {
            type: "response.output_text.delta",
            delta: " there",
            output_index: 0,
            content_index: 0,
          },
        },
        {
          event: "response.completed",
          data: {
            type: "response.completed",
            response: {
              id: "resp_1",
              object: "response",
              status: "completed",
              usage: { input_tokens: 42, output_tokens: 7 },
            },
          },
        },
      ]);
    });

    const provider = openai({
      fetch: fakeFetch as unknown as typeof fetch,
      apiKey: "test-key",
    });
    const chunks: string[] = [];
    const result = await provider.stream(
      { ...baseOptions, effort: "medium", temperature: 0.7 },
      { text: (t) => chunks.push(t) },
    );

    expect(chunks.join("")).toBe("Hello there");
    expect(result).toEqual({
      inputTokens: 42,
      outputTokens: 7,
      text: "Hello there",
    });

    expect(requestBody.model).toBe("test-model");
    expect(requestBody.instructions).toBe("你是 WorkBot");
    expect(requestBody.input).toEqual([{ role: "user", content: "你好" }]);
    expect(requestBody.max_output_tokens).toBe(256);
    expect(requestBody.reasoning).toEqual({ effort: "medium" });
    expect(requestBody.stream).toBe(true);
    // 当前 gpt-5.4 系标记为不接受 temperature，即使调用方传了也不发送。
    expect("temperature" in requestBody).toBe(false);
  });

  it("response.failed 时抛错", async () => {
    const fakeFetch = vi.fn(async () =>
      sse([
        {
          event: "response.failed",
          data: {
            type: "response.failed",
            response: {
              id: "resp_2",
              status: "failed",
              error: { message: "boom" },
            },
          },
        },
      ]),
    );
    const provider = openai({
      fetch: fakeFetch as unknown as typeof fetch,
      apiKey: "test-key",
    });
    await expect(provider.stream(baseOptions, {})).rejects.toThrow("boom");
  });
});
