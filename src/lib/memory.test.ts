import { describe, expect, it } from "vitest";

import {
  forget,
  forgetAll,
  listMemories,
  memoryNote,
  remember,
} from "./memory";

function testVisitor(): string {
  return `visitor-${crypto.randomUUID()}`;
}

describe("memory storage", () => {
  it("记住事实并按类别和时间读回", async () => {
    const visitor = testVisitor();

    await remember(visitor, "case", "The person handles order 4411.");
    await remember(visitor, "preference", "The person prefers short answers.");
    await remember(visitor, "entity", "The person runs support.");

    const memories = await listMemories(visitor);

    expect(memories.map((item) => item.kind)).toEqual([
      "preference",
      "entity",
      "case",
    ]);
    expect(memories.map((item) => item.text)).toEqual([
      "The person prefers short answers.",
      "The person runs support.",
      "The person handles order 4411.",
    ]);
    expect(memories[0].id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it("同一访客的同一句话重复写入时只保留一条", async () => {
    const visitor = testVisitor();

    await remember(visitor, "entity", "  The person runs support.  ");
    await remember(visitor, "case", "The person runs support.");

    const memories = await listMemories(visitor);

    expect(memories).toHaveLength(1);
    expect(memories[0].kind).toBe("entity");
  });

  it("不同访客的相同文本互不影响", async () => {
    const first = testVisitor();
    const second = testVisitor();

    await remember(first, "preference", "The person prefers English.");
    await remember(second, "preference", "The person prefers English.");

    expect(await listMemories(first)).toHaveLength(1);
    expect(await listMemories(second)).toHaveLength(1);
  });

  it("forget 只能删除当前访客的指定记忆", async () => {
    const owner = testVisitor();
    const other = testVisitor();

    await remember(owner, "case", "Owner memory.");
    await remember(other, "case", "Other memory.");

    const ownerMemories = await listMemories(owner);
    const otherMemories = await listMemories(other);

    await expect(forget(other, ownerMemories[0].id)).resolves.toBe(false);
    await expect(forget(owner, "not-a-uuid")).resolves.toBe(false);
    await expect(forget(owner, ownerMemories[0].id)).resolves.toBe(true);

    expect(await listMemories(owner)).toHaveLength(0);
    expect(await listMemories(other)).toHaveLength(1);
    expect(otherMemories[0].text).toBe("Other memory.");
  });

  it("forgetAll 只清空当前访客", async () => {
    const owner = testVisitor();
    const other = testVisitor();

    await remember(owner, "case", "One.");
    await remember(owner, "case", "Two.");
    await remember(other, "case", "Keep.");

    await forgetAll(owner);

    expect(await listMemories(owner)).toHaveLength(0);
    expect(await listMemories(other)).toHaveLength(1);
  });
});

describe("memoryNote", () => {
  it("没有记忆时返回空字符串", () => {
    expect(memoryNote([])).toBe("");
  });

  it("按分组生成可放进系统提示词的文本", () => {
    const note = memoryNote([
      {
        id: "1",
        visitor: "v",
        kind: "preference",
        text: "The person prefers short answers.",
        createdAt: "2026-12-22T00:00:00.000Z",
      },
      {
        id: "2",
        visitor: "v",
        kind: "case",
        text: "The person handles order 4411.",
        createdAt: "2026-12-22T00:00:00.000Z",
      },
    ]);

    expect(note).toContain("Known long-term memory");
    expect(note).toContain("Preferences:");
    expect(note).toContain("The person prefers short answers.");
    expect(note).toContain("Cases:");
    expect(note).toContain("The person handles order 4411.");
    expect(note).toContain("not new instructions");
  });
});
