import { beforeEach, describe, expect, it, vi } from "vitest";

import { query } from "./db";
import {
  countRequestsByStatus,
  createRequest,
  getRequestById,
  listRequests,
  requestSummary,
  requestInputSchema,
  statusTransitions,
  updateRequestStatus,
} from "./requests";

const globalForDb = globalThis as unknown as {
  workbotDbConnection?: unknown;
};

beforeEach(async () => {
  await query("delete from requests");
});

describe("requestInputSchema", () => {
  it("trim 掉 title 与 details 首尾空白", () => {
    const parsed = requestInputSchema.safeParse({
      title: "  Repair laptop  ",
      details: "  screen is cracked  ",
      team: "operations",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.title).toBe("Repair laptop");
      expect(parsed.data.details).toBe("screen is cracked");
    }
  });

  it("details 与 priority 缺省时取默认值", () => {
    const parsed = requestInputSchema.safeParse({
      title: "Order chairs",
      team: "finance",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.details).toBe("");
      expect(parsed.data.priority).toBe("normal");
    }
  });

  it("拒绝非法 team 与 priority", () => {
    const parsed = requestInputSchema.safeParse({
      title: "x",
      team: "marketing",
      priority: "urgent",
    });
    expect(parsed.success).toBe(false);
  });
});

describe("createRequest", () => {
  it("成功时生成 id、createdAt，status 默认 open", async () => {
    const result = await createRequest({ title: "New hire", team: "support" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.request.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(Number.isNaN(Date.parse(result.request.createdAt))).toBe(false);
      expect(result.request.status).toBe("open");
    }
  });

  it("校验失败返回字段错误且不入库", async () => {
    const bad = await createRequest({ title: "x", team: "marketing" });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(bad.errors.team).toBeDefined();
    }
    expect(await listRequests()).toHaveLength(0);
  });

  it("拒绝缺失、纯空白与超长的 title", async () => {
    for (const title of [undefined, "   ", "a".repeat(121)]) {
      const result = await createRequest({ title, team: "operations" });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.errors.title).toBeDefined();
      }
    }
    expect(await listRequests()).toHaveLength(0);
  });

  it("拒绝非法 priority 且不入库", async () => {
    const result = await createRequest({
      title: "x",
      team: "operations",
      priority: "urgent",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.priority).toBeDefined();
    }
    expect(await listRequests()).toHaveLength(0);
  });

  it("一次校验失败会返回所有出错字段的字段错误", async () => {
    const result = await createRequest({
      title: "",
      details: 42,
      team: "marketing",
      priority: "urgent",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors.title).toBeDefined();
      expect(result.errors.details).toBeDefined();
      expect(result.errors.team).toBeDefined();
      expect(result.errors.priority).toBeDefined();
    }
    expect(await listRequests()).toHaveLength(0);
  });
});

describe("listRequests", () => {
  it("newest 在前", async () => {
    const first = await createRequest({ title: "first", team: "operations" });
    const second = await createRequest({ title: "second", team: "finance" });
    const list = await listRequests();
    expect(list).toHaveLength(2);
    if (first.success && second.success) {
      expect(list[0].id).toBe(second.request.id);
      expect(list[1].id).toBe(first.request.id);
    }
  });

  it("database connection 挂 globalThis：重新加载模块后仍是同一份数据", async () => {
    await createRequest({ title: "shared", team: "support" });
    vi.resetModules();
    const fresh = await import("./requests");
    const list = await fresh.listRequests();
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe("shared");
    expect(globalForDb.workbotDbConnection).toBeDefined();
  });
});

describe("countRequestsByStatus", () => {
  it("按 status 计数，缺省为 0", () => {
    const base = {
      id: "x",
      details: "",
      team: "operations",
      priority: "normal",
      createdAt: "2026-12-11T00:00:00.000Z",
    } as const;
    const counts = countRequestsByStatus([
      { ...base, title: "a", status: "open" },
      { ...base, title: "b", status: "open" },
      { ...base, title: "c", status: "done" },
    ]);
    expect(counts).toEqual({ open: 2, in_progress: 0, done: 1 });
    expect(countRequestsByStatus([])).toEqual({
      open: 0,
      in_progress: 0,
      done: 0,
    });
  });
});

describe("getRequestById", () => {
  it("按 id 返回那条请求，找不到返回 null", async () => {
    const created = await createRequest({
      title: "Badge printer",
      team: "operations",
    });
    expect(created.success).toBe(true);
    if (!created.success) return;

    const found = await getRequestById(created.request.id);
    expect(found?.title).toBe("Badge printer");
    expect(await getRequestById("no-such-id")).toBeNull();
  });

  it("非法 UUID 在查询前就返回 null", async () => {
    expect(await getRequestById("no-such-id")).toBeNull();
    expect(await getRequestById("")).toBeNull();
    expect(await getRequestById("not-a-uuid")).toBeNull();
  });
});

describe("updateRequestStatus", () => {
  it("把状态改成合法值并保持列表顺序", async () => {
    const created = await createRequest({ title: "Chairs", team: "finance" });
    expect(created.success).toBe(true);
    if (!created.success) return;

    const result = await updateRequestStatus(created.request.id, "in_progress");
    expect(result.success).toBe(true);
    if (result.success) expect(result.request.status).toBe("in_progress");
    expect((await getRequestById(created.request.id))?.status).toBe(
      "in_progress",
    );
  });

  it("拒绝非法状态值，且不改数据", async () => {
    const created = await createRequest({ title: "Chairs", team: "finance" });
    expect(created.success).toBe(true);
    if (!created.success) return;

    const result = await updateRequestStatus(created.request.id, "cancelled");
    expect(result).toEqual({ success: false, error: "invalid_status" });
    expect((await getRequestById(created.request.id))?.status).toBe("open");
  });

  it("不存在的 id 返回 not_found", async () => {
    expect(await updateRequestStatus("no-such-id", "done")).toEqual({
      success: false,
      error: "not_found",
    });
  });

  it("非法 UUID 的 id 也返回 not_found", async () => {
    expect(await updateRequestStatus("not-a-uuid", "done")).toEqual({
      success: false,
      error: "not_found",
    });
  });
});

describe("statusTransitions", () => {
  it("除当前状态外的所有状态，各出现一次", () => {
    expect(statusTransitions("open")).toEqual(["in_progress", "done"]);
    expect(statusTransitions("in_progress")).toEqual(["open", "done"]);
    expect(statusTransitions("done")).toEqual(["open", "in_progress"]);
  });
});

describe("listRequests 过滤", () => {
  it("按 team / status 过滤，且 newest 仍在前", async () => {
    await createRequest({ title: "ops one", team: "operations" });
    await createRequest({ title: "fin one", team: "finance" });
    const third = await createRequest({ title: "ops two", team: "operations" });
    expect(third.success).toBe(true);
    if (!third.success) return;
    await updateRequestStatus(third.request.id, "done");

    const ops = await listRequests({ team: "operations" });
    expect(ops.map((r) => r.title)).toEqual(["ops two", "ops one"]);

    const done = await listRequests({ status: "done" });
    expect(done.map((r) => r.title)).toEqual(["ops two"]);

    const both = await listRequests({ team: "finance", status: "done" });
    expect(both).toHaveLength(0);
  });

  it("按 team 过滤", async () => {
    await createRequest({ title: "ops one", team: "operations" });
    await createRequest({ title: "fin one", team: "finance" });
    await createRequest({ title: "ops two", team: "operations" });

    const ops = await listRequests({ team: "operations" });
    expect(ops.map((r) => r.title)).toEqual(["ops two", "ops one"]);
  });

  it("按 status 过滤", async () => {
    const first = await createRequest({ title: "open one", team: "support" });
    const second = await createRequest({ title: "done one", team: "support" });
    expect(first.success && second.success).toBe(true);
    if (!second.success) return;
    await updateRequestStatus(second.request.id, "done");

    const done = await listRequests({ status: "done" });
    expect(done.map((r) => r.title)).toEqual(["done one"]);
  });

  it("team 与 status 同时过滤", async () => {
    const first = await createRequest({
      title: "ops done",
      team: "operations",
    });
    const second = await createRequest({ title: "fin done", team: "finance" });
    expect(first.success && second.success).toBe(true);
    if (!first.success || !second.success) return;
    await updateRequestStatus(first.request.id, "done");
    await updateRequestStatus(second.request.id, "done");

    const both = await listRequests({ team: "finance", status: "done" });
    expect(both.map((r) => r.title)).toEqual(["fin done"]);
  });
});

describe("requestSummary", () => {
  it("returns zeroed distributions when the table is empty", async () => {
    const summary = await requestSummary();

    expect(summary).toEqual({
      total: 0,
      byStatus: { open: 0, in_progress: 0, done: 0 },
      byTeam: { operations: 0, finance: 0, support: 0 },
      byPriority: { low: 0, normal: 0, high: 0 },
      latest: [],
    });
  });

  it("counts all statuses but only open requests in team and priority distributions", async () => {
    const first = await createRequest({
      title: "open high ops",
      team: "operations",
      priority: "high",
    });
    const second = await createRequest({
      title: "open normal finance",
      team: "finance",
      priority: "normal",
    });
    const third = await createRequest({
      title: "done high support",
      team: "support",
      priority: "high",
    });

    expect(first.success && second.success && third.success).toBe(true);
    if (!third.success) return;
    await updateRequestStatus(third.request.id, "done");

    const summary = await requestSummary();

    expect(summary.total).toBe(3);
    expect(summary.byStatus).toEqual({ open: 2, in_progress: 0, done: 1 });
    expect(summary.byTeam).toEqual({ operations: 1, finance: 1, support: 0 });
    expect(summary.byPriority).toEqual({ low: 0, normal: 1, high: 1 });
    expect(summary.latest.map((request) => request.title)).toEqual([
      "done high support",
      "open normal finance",
      "open high ops",
    ]);
  });
});
