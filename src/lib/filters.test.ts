import { describe, expect, it } from "vitest";

import { buildRequestsHref, requestFiltersSchema } from "./filters";

describe("requestFiltersSchema", () => {
  it("解析合法的 team / status", () => {
    expect(
      requestFiltersSchema.parse({ team: "finance", status: "open" }),
    ).toEqual({ team: "finance", status: "open" });
  });

  it("未知值当作没传（?team=legal 显示全量列表）", () => {
    expect(requestFiltersSchema.parse({ team: "legal" })).toEqual({
      team: undefined,
    });
    expect(requestFiltersSchema.parse({ status: "cancelled" })).toEqual({
      status: undefined,
    });
  });

  it("重复参数（数组）也当作没传，不抛错", () => {
    expect(
      requestFiltersSchema.parse({ team: ["finance", "support"] }),
    ).toEqual({
      team: undefined,
    });
  });

  it("什么都没传就是空条件", () => {
    expect(requestFiltersSchema.parse({})).toEqual({
      team: undefined,
      status: undefined,
    });
  });
});

describe("buildRequestsHref", () => {
  it("保留另一个维度，空条件回到 /requests", () => {
    expect(buildRequestsHref({})).toBe("/requests");
    expect(buildRequestsHref({ team: "operations" })).toBe(
      "/requests?team=operations",
    );
    expect(buildRequestsHref({ team: "operations", status: "done" })).toBe(
      "/requests?team=operations&status=done",
    );
    expect(buildRequestsHref({ status: "open" })).toBe("/requests?status=open");
  });
});
