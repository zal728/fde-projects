import { beforeEach, describe, expect, it } from "vitest";

import type { Request as WorkbotRequest } from "@/lib/requests";

import { GET, POST } from "./route";
import {
  requestResponseSchema,
  requestsErrorResponseSchema,
  requestsListResponseSchema,
} from "./types";

const globalForRequests = globalThis as unknown as {
  workbotRequests?: WorkbotRequest[];
};

const url = "http://localhost/api/requests";

function post(body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  globalForRequests.workbotRequests = [];
});

describe("GET /api/requests", () => {
  it("空库返回 200 与空数组，且过响应 schema", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(requestsListResponseSchema.safeParse(json).success).toBe(true);
    expect(json.requests).toEqual([]);
  });

  it("返回 newest 在前，且过响应 schema", async () => {
    await POST(post({ title: "first", team: "operations" }));
    await POST(post({ title: "second", team: "finance" }));
    const res = await GET();
    const json = await res.json();
    expect(requestsListResponseSchema.safeParse(json).success).toBe(true);
    expect(json.requests.map((r: WorkbotRequest) => r.title)).toEqual([
      "second",
      "first",
    ]);
  });
});

describe("POST /api/requests", () => {
  it("合法输入 201，返回完整 request 且过响应 schema", async () => {
    const res = await POST(
      post({ title: "New laptop", team: "operations", priority: "high" }),
    );
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(requestResponseSchema.safeParse(json).success).toBe(true);
    expect(json.request.title).toBe("New laptop");
    expect(json.request.status).toBe("open");
    expect(json.request.priority).toBe("high");
  });

  it("非法输入 400 带字段错误，且不入库", async () => {
    const res = await POST(post({ title: "", team: "marketing" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(requestsErrorResponseSchema.safeParse(json).success).toBe(true);
    expect(json.error).toBe("invalid input");
    expect(json.issues.title).toBeDefined();
    expect(json.issues.team).toBeDefined();
    const list = await GET();
    expect((await list.json()).requests).toHaveLength(0);
  });

  it("非 JSON body 400", async () => {
    const res = await POST(
      new Request(url, { method: "POST", body: "not json" }),
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(requestsErrorResponseSchema.safeParse(json).success).toBe(true);
  });
});
