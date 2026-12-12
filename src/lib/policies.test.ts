import { describe, expect, it } from "vitest";

import {
  getAllPolicies,
  getPolicyBySlug,
  policyFrontMatterSchema,
  policySlugSchema,
} from "./policies";

describe("policySlugSchema", () => {
  it("只接受小写字母、数字与连字符", () => {
    expect(policySlugSchema.safeParse("customer-refunds").success).toBe(true);
    expect(policySlugSchema.safeParse("remote-work-2").success).toBe(true);
    expect(policySlugSchema.safeParse("Customer-Refunds").success).toBe(false);
    expect(policySlugSchema.safeParse("remote_work").success).toBe(false);
  });
});

describe("policyFrontMatterSchema", () => {
  it("接受合规 frontmatter，拒绝坏的 owner 与日期", () => {
    expect(
      policyFrontMatterSchema.safeParse({
        title: "Remote work",
        owner: "operations",
        updated: "2026-04-02",
      }).success,
    ).toBe(true);
    expect(
      policyFrontMatterSchema.safeParse({
        title: "Remote work",
        owner: "marketing",
        updated: "2026-04-02",
      }).success,
    ).toBe(false);
    expect(
      policyFrontMatterSchema.safeParse({
        title: "Remote work",
        owner: "operations",
        updated: "2 April 2026",
      }).success,
    ).toBe(false);
  });
});

describe("政策文件", () => {
  it("8 篇基线政策全部能读出来并通过校验，按标题排序", () => {
    const policies = getAllPolicies();
    const slugs = policies.map((policy) => policy.slug);
    // 只校验「至少这 8 篇在」：照 AGENTS.md 加第 9 篇不该让测试挂掉
    for (const expected of [
      "customer-refunds",
      "data-retention",
      "expense-reimbursement",
      "incident-response",
      "remote-work",
      "support-response-times",
      "travel-booking",
      "vendor-onboarding",
    ]) {
      expect(slugs).toContain(expected);
    }
    for (const policy of policies) {
      expect(policy.title.length).toBeGreaterThan(0);
      expect(policy.body.length).toBeGreaterThan(0);
    }
    const titles = policies.map((policy) => policy.title);
    expect([...titles].sort((a, b) => a.localeCompare(b))).toEqual(titles);
  });

  it("按 slug 取到对应那篇", () => {
    const policy = getPolicyBySlug("customer-refunds");
    expect(policy?.title).toBe("Customer refunds");
    expect(policy?.owner).toBe("support");
  });

  it("不是 slug 的路径在读文件之前就被拒绝", () => {
    expect(getPolicyBySlug("../package")).toBeNull();
    expect(getPolicyBySlug("policies")).toBeNull();
    expect(getPolicyBySlug("no-such-policy")).toBeNull();
  });
});
