import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { anthropic, openai } from "./providers";
import {
  createToolRegistry,
  tool,
  toolInputSchema,
  type ToolResult,
} from "./tools";

function sseResponse(events: Array<{ event: string; data: unknown }>) {
  const body = events
    .map(
      (event) =>
        `event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`,
    )
    .join("");

  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

interface AnthropicMessageSpec {
  stopReason: string;
  content: Array<Record<string, unknown>>;
  outputTokens?: number;
  inputTokens?: number;
}

function anthropicResponse(spec: AnthropicMessageSpec) {
  const events: Array<{ event: string; data: unknown }> = [
    {
      event: "message_start",
      data: {
        type: "message_start",
        message: {
          id: "msg_test",
          type: "message",
          role: "assistant",
          content: [],
          model: "test-model",
          stop_reason: null,
          usage: { input_tokens: spec.inputTokens ?? 10, output_tokens: 1 },
        },
      },
    },
  ];

  spec.content.forEach((block, index) => {
    if (block.type === "text") {
      events.push(
        {
          event: "content_block_start",
          data: {
            type: "content_block_start",
            index,
            content_block: { type: "text", text: "" },
          },
        },
        {
          event: "content_block_delta",
          data: {
            type: "content_block_delta",
            index,
            delta: { type: "text_delta", text: block.text ?? "" },
          },
        },
        {
          event: "content_block_stop",
          data: { type: "content_block_stop", index },
        },
      );
      return;
    }

    events.push(
      {
        event: "content_block_start",
        data: {
          type: "content_block_start",
          index,
          content_block: {
            type: "tool_use",
            id: block.id,
            name: block.name,
            input: {},
          },
        },
      },
      {
        event: "content_block_delta",
        data: {
          type: "content_block_delta",
          index,
          delta: {
            type: "input_json_delta",
            partial_json: JSON.stringify(block.input ?? {}),
          },
        },
      },
      {
        event: "content_block_stop",
        data: { type: "content_block_stop", index },
      },
    );
  });

  events.push(
    {
      event: "message_delta",
      data: {
        type: "message_delta",
        delta: { stop_reason: spec.stopReason, stop_sequence: null },
        usage: { output_tokens: spec.outputTokens ?? 12 },
      },
    },
    { event: "message_stop", data: { type: "message_stop" } },
  );

  return sseResponse(events);
}

function openaiResponse(
  response: Record<string, unknown>,
  eventType = "response.completed",
) {
  return sseResponse([
    {
      event: eventType,
      data: {
        type: eventType,
        response: {
          id: "resp_test",
          object: "response",
          status:
            eventType === "response.incomplete" ? "incomplete" : "completed",
          usage: { input_tokens: 20, output_tokens: 8 },
          ...response,
        },
      },
    },
  ]);
}

const toolOptions = {
  model: "test-model",
  system: "You are WorkBot.",
  messages: [{ role: "user" as const, content: "calculate" }],
  maxTokens: 512,
};

const calculatorDeclaration = {
  name: "calculator",
  description: "calculate",
  inputSchema: {
    type: "object",
    properties: { expression: { type: "string" } },
    required: ["expression"],
  },
};

function requestBody(fetchMock: ReturnType<typeof vi.fn>, callIndex: number) {
  const init = fetchMock.mock.calls[callIndex]?.[1] as RequestInit;
  return JSON.parse(init.body as string) as Record<string, unknown>;
}

describe("Anthropic tool loop", () => {
  it("executes one tool and sends tool_result back with the original tool_use_id", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        anthropicResponse({
          stopReason: "tool_use",
          content: [
            {
              type: "tool_use",
              id: "call_1",
              name: "calculator",
              input: { expression: "0.18 * 2450" },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        anthropicResponse({
          stopReason: "end_turn",
          content: [{ type: "text", text: "441" }],
        }),
      );

    const runTool = vi.fn(async (): Promise<ToolResult> => ({
      ok: true,
      output: "441",
    }));
    const toolEvents: Array<Record<string, unknown>> = [];

    const provider = anthropic({
      fetch: fetchMock as unknown as typeof fetch,
      apiKey: "test-key",
    });

    const result = await provider.stream(
      { ...toolOptions, tools: [calculatorDeclaration], runTool },
      {
        tool: (call) =>
          toolEvents.push(call as unknown as Record<string, unknown>),
      },
    );

    expect(result.text).toBe("441");
    expect(runTool).toHaveBeenCalledWith("calculator", {
      expression: "0.18 * 2450",
    });
    expect(toolEvents[0]).toMatchObject({
      id: "call_1",
      name: "calculator",
      output: "441",
      isError: false,
    });

    const secondBody = requestBody(fetchMock, 1);
    const messages = secondBody.messages as Array<Record<string, unknown>>;
    expect(messages).toHaveLength(3);
    expect(messages[1]).toMatchObject({ role: "assistant" });
    expect(messages[1]?.content).toEqual([
      {
        type: "tool_use",
        id: "call_1",
        name: "calculator",
        input: { expression: "0.18 * 2450" },
      },
    ]);
    expect(messages[2]).toEqual({
      role: "user",
      content: [
        {
          type: "tool_result",
          tool_use_id: "call_1",
          content: "441",
          is_error: false,
        },
      ],
    });
  });

  it("keeps parallel tool results in one user message and original order", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        anthropicResponse({
          stopReason: "tool_use",
          content: [
            { type: "tool_use", id: "a", name: "first", input: { value: 1 } },
            { type: "tool_use", id: "b", name: "second", input: { value: 2 } },
          ],
        }),
      )
      .mockResolvedValueOnce(
        anthropicResponse({
          stopReason: "end_turn",
          content: [{ type: "text", text: "done" }],
        }),
      );

    const runTool = vi.fn(async (name: string) => ({
      ok: true,
      output: name,
    }));

    const provider = anthropic({
      fetch: fetchMock as unknown as typeof fetch,
      apiKey: "test-key",
    });

    await provider.stream(
      { ...toolOptions, tools: [calculatorDeclaration], runTool },
      {},
    );

    const messages = requestBody(fetchMock, 1).messages as Array<
      Record<string, unknown>
    >;
    const toolResultMessage = messages[2];
    expect(toolResultMessage.role).toBe("user");
    expect(toolResultMessage.content).toEqual([
      {
        type: "tool_result",
        tool_use_id: "a",
        content: "first",
        is_error: false,
      },
      {
        type: "tool_result",
        tool_use_id: "b",
        content: "second",
        is_error: false,
      },
    ]);
  });

  it("turns unknown tools, invalid arguments, and thrown errors into error tool results", async () => {
    const registry = createToolRegistry({ braveApiKey: "" });
    registry.register(
      tool({
        name: "boom",
        description: "always throws",
        input: z.object({}),
        run() {
          throw new Error("database down");
        },
      }),
    );

    const declarations = registry.getAll().map((item) => ({
      name: item.name,
      description: item.description,
      inputSchema: toolInputSchema(item),
    }));

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        anthropicResponse({
          stopReason: "tool_use",
          content: [
            {
              type: "tool_use",
              id: "unknown-call",
              name: "missing",
              input: {},
            },
            {
              type: "tool_use",
              id: "invalid-call",
              name: "calculator",
              input: { wrongField: true },
            },
            { type: "tool_use", id: "thrown-call", name: "boom", input: {} },
          ],
        }),
      )
      .mockResolvedValueOnce(
        anthropicResponse({
          stopReason: "end_turn",
          content: [{ type: "text", text: "recovered" }],
        }),
      );

    const provider = anthropic({
      fetch: fetchMock as unknown as typeof fetch,
      apiKey: "test-key",
    });

    const result = await provider.stream(
      {
        ...toolOptions,
        tools: declarations,
        runTool: (name, input) => registry.execute(name, input),
      },
      {},
    );

    expect(result.text).toBe("recovered");
    const messages = requestBody(fetchMock, 1).messages as Array<
      Record<string, unknown>
    >;
    const results = messages[2]?.content as Array<Record<string, unknown>>;

    expect(results).toHaveLength(3);
    expect(results.map((item) => item.tool_use_id)).toEqual([
      "unknown-call",
      "invalid-call",
      "thrown-call",
    ]);
    expect(results.every((item) => item.is_error === true)).toBe(true);
    expect(String(results[0]?.content)).toContain('Unknown tool "missing"');
    expect(String(results[1]?.content)).toContain(
      "Invalid input for calculator",
    );
    expect(String(results[2]?.content)).toContain("database down");
  });

  it("does not execute a tool when max_tokens truncates the tool call", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      anthropicResponse({
        stopReason: "max_tokens",
        content: [
          {
            type: "tool_use",
            id: "truncated",
            name: "calculator",
            input: { expression: "1234 * 5678" },
          },
        ],
      }),
    );
    const runTool = vi.fn();

    const provider = anthropic({
      fetch: fetchMock as unknown as typeof fetch,
      apiKey: "test-key",
    });

    await expect(
      provider.stream(
        { ...toolOptions, tools: [calculatorDeclaration], runTool },
        {},
      ),
    ).rejects.toThrow(/truncated/i);
    expect(runTool).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stops requesting tools after the round budget and asks for a final answer", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        anthropicResponse({
          stopReason: "tool_use",
          content: [
            {
              type: "tool_use",
              id: "a",
              name: "calculator",
              input: { expression: "1" },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        anthropicResponse({
          stopReason: "end_turn",
          content: [{ type: "text", text: "final" }],
        }),
      );

    const provider = anthropic({
      fetch: fetchMock as unknown as typeof fetch,
      apiKey: "test-key",
    });

    await provider.stream(
      {
        ...toolOptions,
        maxToolRounds: 1,
        tools: [calculatorDeclaration],
        runTool: async () => ({ ok: true, output: "1" }),
      },
      {},
    );

    const finalBody = requestBody(fetchMock, 1);
    expect(finalBody.tools).toBeUndefined();
    expect(String(finalBody.system)).toContain("tool-call budget");
  });
});

describe("OpenAI Responses tool loop", () => {
  it("preserves reasoning/function_call output and returns function_call_output by call_id", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        openaiResponse({
          output_text: "",
          output: [
            { type: "reasoning", id: "rs_1", summary: [] },
            {
              type: "function_call",
              call_id: "call_openai_1",
              name: "calculator",
              arguments: JSON.stringify({ expression: "0.18 * 2450" }),
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        openaiResponse({
          output_text: "441",
          output: [
            {
              type: "message",
              id: "msg_final",
              role: "assistant",
              content: [{ type: "output_text", text: "441" }],
            },
          ],
        }),
      );

    const runTool = vi.fn(async () => ({ ok: true, output: "441" }));
    const provider = openai({
      fetch: fetchMock as unknown as typeof fetch,
      apiKey: "test-key",
    });

    const result = await provider.stream(
      { ...toolOptions, tools: [calculatorDeclaration], runTool },
      {},
    );

    expect(result.text).toBe("441");
    const firstBody = requestBody(fetchMock, 0);
    expect(firstBody.tools).toEqual([
      {
        type: "function",
        name: "calculator",
        description: "calculate",
        parameters: calculatorDeclaration.inputSchema,
        strict: true,
      },
    ]);

    const secondBody = requestBody(fetchMock, 1);
    const input = secondBody.input as Array<Record<string, unknown>>;
    expect(input[1]).toMatchObject({ type: "reasoning", id: "rs_1" });
    expect(input[2]).toMatchObject({
      type: "function_call",
      call_id: "call_openai_1",
      name: "calculator",
    });
    expect(input[3]).toEqual({
      type: "function_call_output",
      call_id: "call_openai_1",
      output: "441",
    });
  });

  it("does not execute incomplete function calls", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      openaiResponse(
        {
          output: [
            {
              type: "function_call",
              call_id: "partial",
              name: "calculator",
              arguments: '{"expression":"1234 *',
            },
          ],
        },
        "response.incomplete",
      ),
    );
    const runTool = vi.fn();

    const provider = openai({
      fetch: fetchMock as unknown as typeof fetch,
      apiKey: "test-key",
    });

    await expect(
      provider.stream(
        { ...toolOptions, tools: [calculatorDeclaration], runTool },
        {},
      ),
    ).rejects.toThrow(/incomplete/i);
    expect(runTool).not.toHaveBeenCalled();
  });
});
