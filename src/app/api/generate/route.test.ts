import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

const requestSummary = vi.fn();

vi.mock("@/lib/requests", () => ({
  requestSummary: () => requestSummary(),
}));

let capturedModelInput: unknown = null;

vi.mock("@/lib/chat", () => ({
  chatModel: () =>
    new MockLanguageModelV4({
      doStream: async (options) => {
        capturedModelInput = options;
        return {
          stream: simulateReadableStream({
            chunks: [
              { type: "text-start", id: "text-1" },
              {
                type: "text-delta",
                id: "text-1",
                delta: [
                  '{"op":"add","path":"/root","value":"main"}',
                  '{"op":"add","path":"/elements/main","value":{"type":"Page","props":{"title":"Ops"},"children":[]}}',
                  "",
                ].join("\n"),
              },
              { type: "text-end", id: "text-1" },
              {
                type: "finish",
                finishReason: { unified: "stop", raw: undefined },
                logprobs: undefined,
                usage: {
                  inputTokens: {
                    total: 10,
                    noCache: 10,
                    cacheRead: undefined,
                    cacheWrite: undefined,
                  },
                  outputTokens: { total: 20, text: 20, reasoning: undefined },
                },
              },
            ],
          }),
        };
      },
    }),
}));

function postJson(body: unknown): Request {
  return new Request("http://localhost/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const summary = {
  total: 4,
  byStatus: { open: 2, in_progress: 1, done: 1 },
  byTeam: { operations: 2, finance: 0, support: 0 },
  byPriority: { low: 0, normal: 1, high: 1 },
  latest: [
    {
      id: "r1",
      title: "Printer offline",
      details: "",
      team: "operations",
      priority: "high",
      status: "open",
      createdAt: "2026-12-22T00:00:00.000Z",
    },
  ],
};

describe("POST /api/generate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedModelInput = null;
    requestSummary.mockResolvedValue(summary);
  });

  it("returns 400 for an empty prompt", async () => {
    const response = await POST(postJson({ prompt: "   " }));
    expect(response.status).toBe(400);
    expect(requestSummary).not.toHaveBeenCalled();
  });

  it("streams JSON patches and gives the model live summary data", async () => {
    const response = await POST(
      postJson({ prompt: "Build an operations dashboard" }),
    );

    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).toContain('"path":"/root"');
    expect(text).toContain('"path":"/elements/main"');

    const modelInput = JSON.stringify(capturedModelInput);
    expect(modelInput).toContain("Printer offline");
    expect(modelInput).toMatch(/total\\?"\s*:\s*4/);
    expect(modelInput).toContain("BarChart");
    expect(modelInput).toContain("submit_request");
  });

  it("passes the current spec through context.previousSpec for edits", async () => {
    const currentSpec = {
      root: "main",
      elements: {
        main: {
          type: "Page",
          props: { title: "Existing dashboard" },
          children: [],
        },
      },
      state: {},
    };

    const response = await POST(
      postJson({
        prompt: "Change the team chart to a pie chart",
        context: { previousSpec: currentSpec },
      }),
    );

    expect(response.status).toBe(200);
    await response.text();

    const modelInput = JSON.stringify(capturedModelInput);
    expect(modelInput).toContain("Existing dashboard");
    expect(modelInput).toContain("Change the team chart to a pie chart");
  });
});
