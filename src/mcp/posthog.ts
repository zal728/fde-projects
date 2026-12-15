import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

type JsonObject = Record<string, unknown>;

/** fetch 由调用方注入，测试用假 fetch，入口用真实 fetch。 */
export type PostHogFetch = (
  url: string,
  init?: RequestInit,
) => Promise<Response>;

type PostHogConfig = {
  projectId: string;
  personalKey: string;
};

type EventRecord = {
  event: string;
  timestamp: string | null;
  properties: JsonObject;
};

type EventDefinition = {
  name: string;
  lastSeenAt: string | null;
};

const POSTHOG_HOST = "https://us.posthog.com";
const DEFAULT_EVENT_MINUTES = 24 * 60;
const DEFAULT_CHECK_MINUTES = 10;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function textResult(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof value === "string" ? value : JSON.stringify(value),
      },
    ],
  };
}

function errorResult(error: unknown) {
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: errorMessage(error) }],
  };
}

function isRecord(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function posthogConfig(): PostHogConfig {
  const projectId = process.env.POSTHOG_PROJECT_ID;
  const personalKey = process.env.POSTHOG_PERSONAL_KEY;
  if (!projectId || !personalKey) {
    throw new Error(
      "POSTHOG_PROJECT_ID 和 POSTHOG_PERSONAL_KEY 都要设置，PostHog MCP 服务器才能查询项目事件。",
    );
  }
  return { projectId, personalKey };
}

async function posthogGet(
  api: PostHogFetch,
  path: string,
  query: Record<string, string | undefined>,
): Promise<JsonObject> {
  const { personalKey } = posthogConfig();
  const url = new URL(path, POSTHOG_HOST);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      url.searchParams.set(key, value);
    }
  }

  const response = await api(url.toString(), {
    method: "GET",
    headers: { Authorization: `Bearer ${personalKey}` },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `PostHog API 请求失败（HTTP ${response.status}）${detail ? `: ${detail}` : ""}`,
    );
  }
  const body: unknown = await response.json();
  if (!isRecord(body)) {
    throw new Error("PostHog API 返回的不是 JSON 对象。");
  }
  return body;
}

function stripDollarProperties(properties: JsonObject): JsonObject {
  return Object.fromEntries(
    Object.entries(properties).filter(([key]) => !key.startsWith("$")),
  );
}

function afterIso(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

function toEventRecord(value: unknown): EventRecord {
  const row = isRecord(value) ? value : {};
  return {
    event: typeof row.event === "string" ? row.event : "",
    timestamp: typeof row.timestamp === "string" ? row.timestamp : null,
    properties: stripDollarProperties(
      isRecord(row.properties) ? row.properties : {},
    ),
  };
}

async function fetchEvents(
  api: PostHogFetch,
  filters: { event?: string; distinctId?: string; minutes: number },
): Promise<EventRecord[]> {
  const { projectId } = posthogConfig();
  const body = await posthogGet(
    api,
    `/api/projects/${encodeURIComponent(projectId)}/events/`,
    {
      event: filters.event,
      distinct_id: filters.distinctId,
      // 不传 after 时 PostHog 只返回最近 24 小时，所以即使没给筛选条件也必须带。
      after: afterIso(filters.minutes),
    },
  );
  const results = Array.isArray(body.results) ? body.results : [];
  return results.map(toEventRecord);
}

async function fetchEventDefinitions(
  api: PostHogFetch,
): Promise<EventDefinition[]> {
  const { projectId } = posthogConfig();
  const body = await posthogGet(
    api,
    `/api/projects/${encodeURIComponent(projectId)}/event_definitions/`,
    {},
  );
  const results = Array.isArray(body.results) ? body.results : [];
  return results.map((value) => {
    const row = isRecord(value) ? value : {};
    return {
      name: typeof row.name === "string" ? row.name : "",
      lastSeenAt:
        typeof row.last_seen_at === "string" ? row.last_seen_at : null,
    };
  });
}

function latestTimestamp(events: EventRecord[]): string | null {
  let latest: string | null = null;
  let latestMs = -Infinity;
  for (const { timestamp } of events) {
    if (!timestamp) {
      continue;
    }
    const ms = Date.parse(timestamp);
    if (Number.isNaN(ms)) {
      latest ??= timestamp;
      continue;
    }
    if (ms > latestMs) {
      latestMs = ms;
      latest = timestamp;
    }
  }
  return latest;
}

/**
 * PostHog MCP 服务器。fetch 由调用方注入，测试用假 fetch，入口用真实 fetch；
 * 项目 ID 与个人 key 从进程环境变量读取（独立进程，不走 src/lib/config.ts）。
 */
export function posthogServer(api: PostHogFetch): McpServer {
  const server = new McpServer({ name: "workbot-posthog", version: "1.0.0" });

  server.registerTool(
    "get-events",
    {
      description:
        "List PostHog events in a time window, optionally filtered by event name and distinct id. Returns event name, timestamp, and properties without PostHog internal ($-prefixed) properties.",
      inputSchema: {
        event: z.string().optional().describe("Only return this event name."),
        distinctId: z
          .string()
          .optional()
          .describe("Only return events for this distinct id."),
        minutes: z
          .number()
          .int()
          .positive()
          .optional()
          .describe(
            `Look back this many minutes from now (default ${DEFAULT_EVENT_MINUTES}).`,
          ),
      },
    },
    async ({ event, distinctId, minutes }) => {
      try {
        const events = await fetchEvents(api, {
          event,
          distinctId,
          minutes: minutes ?? DEFAULT_EVENT_MINUTES,
        });
        return textResult({ events });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "get-event-definitions",
    {
      description:
        "List every PostHog event definition with its name and last seen time.",
      inputSchema: {},
    },
    async () => {
      try {
        return textResult({ definitions: await fetchEventDefinitions(api) });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "check-event-fired",
    {
      description:
        "Check whether an event fired in the last N minutes and answer in one sentence with the most recent occurrence time.",
      inputSchema: {
        event: z.string().describe("The event name to check."),
        minutes: z
          .number()
          .int()
          .positive()
          .default(DEFAULT_CHECK_MINUTES)
          .describe(
            `Look back this many minutes from now (default ${DEFAULT_CHECK_MINUTES}).`,
          ),
      },
    },
    async ({ event, minutes }) => {
      try {
        const events = await fetchEvents(api, { event, minutes });
        const latest = latestTimestamp(events);
        if (events.length === 0 || !latest) {
          return textResult(
            `未触发，最近 ${minutes} 分钟内没有 ${event} 事件。`,
          );
        }
        return textResult(`已触发，最近一次在 ${latest}。`);
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  return server;
}
