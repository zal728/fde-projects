import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { posthogServer, type PostHogFetch } from "./posthog";

const fetchMock = vi.fn<PostHogFetch>();

let client: Client;
let server: McpServer;

const NOW = new Date("2026-12-15T12:00:00.000Z");

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function textContent(result: CallToolResult): string {
  const content = result.content[0];
  if (content.type !== "text") {
    throw new Error("Expected a text tool result");
  }
  return content.text;
}

async function callTool(name: string, args: Record<string, unknown>) {
  return (await client.callTool({ name, arguments: args })) as CallToolResult;
}

function lastRequest() {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0];
  return { url: new URL(url), init };
}

beforeAll(async () => {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  client = new Client({ name: "workbot-posthog-test", version: "1.0.0" });
  server = posthogServer(fetchMock);
  await server.connect(serverTransport);
  await client.connect(clientTransport);
});

afterAll(async () => {
  await client.close();
  await server.close();
});

beforeEach(() => {
  vi.stubEnv("POSTHOG_PROJECT_ID", "123");
  vi.stubEnv("POSTHOG_PERSONAL_KEY", "phx_test");
  vi.spyOn(Date, "now").mockReturnValue(NOW.getTime());
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("posthog MCP server", () => {
  it("注册三个工具", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "check-event-fired",
      "get-event-definitions",
      "get-events",
    ]);
  });

  it("get-events 拼出过滤 URL、带个人 key 并剥掉 $ 属性", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        results: [
          {
            event: "request_submitted",
            timestamp: "2026-12-15T11:55:00.000Z",
            properties: {
              requestId: "req-1",
              distinct_id: "visitor-1",
              $lib: "posthog-js",
              $current_url: "https://example.com/",
              $set_once: { source: "direct" },
            },
          },
        ],
      }),
    );

    const result = await callTool("get-events", {
      event: "request_submitted",
      distinctId: "visitor-1",
      minutes: 15,
    });

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(textContent(result))).toEqual({
      events: [
        {
          event: "request_submitted",
          timestamp: "2026-12-15T11:55:00.000Z",
          properties: { requestId: "req-1", distinct_id: "visitor-1" },
        },
      ],
    });

    const { url, init } = lastRequest();
    expect(url.origin).toBe("https://us.posthog.com");
    expect(url.pathname).toBe("/api/projects/123/events/");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      event: "request_submitted",
      distinct_id: "visitor-1",
      after: new Date(NOW.getTime() - 15 * 60_000).toISOString(),
    });
    expect(init).toEqual({
      method: "GET",
      headers: { Authorization: "Bearer phx_test" },
    });
  });

  it("get-events 不给筛选条件时仍带 after，默认最近 24 小时", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ results: [] }));

    const result = await callTool("get-events", {});

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(textContent(result))).toEqual({ events: [] });

    const { url } = lastRequest();
    expect(url.pathname).toBe("/api/projects/123/events/");
    expect(url.searchParams.get("event")).toBeNull();
    expect(url.searchParams.get("distinct_id")).toBeNull();
    expect(url.searchParams.get("after")).toBe(
      new Date(NOW.getTime() - 24 * 60 * 60_000).toISOString(),
    );
  });

  it("get-event-definitions 返回事件名和最后出现时间", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        results: [
          {
            id: "1",
            name: "request_submitted",
            last_seen_at: "2026-12-15T11:55:00.000Z",
          },
          { id: "2", name: "request_viewed", last_seen_at: null },
        ],
      }),
    );

    const result = await callTool("get-event-definitions", {});

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(textContent(result))).toEqual({
      definitions: [
        {
          name: "request_submitted",
          lastSeenAt: "2026-12-15T11:55:00.000Z",
        },
        { name: "request_viewed", lastSeenAt: null },
      ],
    });

    const { url, init } = lastRequest();
    expect(url.origin).toBe("https://us.posthog.com");
    expect(url.pathname).toBe("/api/projects/123/event_definitions/");
    expect(url.search).toBe("");
    expect(init).toEqual({
      method: "GET",
      headers: { Authorization: "Bearer phx_test" },
    });
  });

  it("check-event-fired 有事件时回答已触发和最近一次时间", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        results: [
          {
            event: "request_submitted",
            timestamp: "2026-12-15T11:52:00.000Z",
            properties: {},
          },
          {
            event: "request_submitted",
            timestamp: "2026-12-15T11:58:00.000Z",
            properties: {},
          },
        ],
      }),
    );

    const result = await callTool("check-event-fired", {
      event: "request_submitted",
    });

    expect(result.isError).toBeFalsy();
    expect(textContent(result)).toBe(
      "已触发，最近一次在 2026-12-15T11:58:00.000Z。",
    );

    const { url, init } = lastRequest();
    expect(url.pathname).toBe("/api/projects/123/events/");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      event: "request_submitted",
      after: new Date(NOW.getTime() - 10 * 60_000).toISOString(),
    });
    expect(init).toEqual({
      method: "GET",
      headers: { Authorization: "Bearer phx_test" },
    });
  });

  it("check-event-fired 无事件时回答未触发", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ results: [] }));

    const result = await callTool("check-event-fired", {
      event: "request_submitted",
    });

    expect(result.isError).toBeFalsy();
    expect(textContent(result)).toBe(
      "未触发，最近 10 分钟内没有 request_submitted 事件。",
    );

    const { url } = lastRequest();
    expect(Object.fromEntries(url.searchParams)).toEqual({
      event: "request_submitted",
      after: new Date(NOW.getTime() - 10 * 60_000).toISOString(),
    });
  });

  it("PostHog 报错时以 isError 结果返回，不炸掉调用", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: "Invalid token" }, 401));

    const result = await callTool("get-events", {});

    expect(result.isError).toBe(true);
    expect(textContent(result)).toContain("HTTP 401");
    expect(textContent(result)).toContain("Invalid token");
  });
});
