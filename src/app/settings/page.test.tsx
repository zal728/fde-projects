import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const visitorMock = vi.fn();
const listMemoriesMock = vi.fn();

vi.mock("@/lib/visitor", () => ({
  visitorId: () => visitorMock(),
}));

vi.mock("@/lib/memory", () => ({
  memoryKinds: ["preference", "entity", "case"],
  listMemories: (...args: unknown[]) => listMemoriesMock(...args),
}));

import { MemorySettings } from "./page";

describe("/settings", () => {
  beforeEach(() => {
    visitorMock.mockReset();
    listMemoriesMock.mockReset();
  });

  it("没有 visitor 时提示刷新，不读取记忆", async () => {
    visitorMock.mockResolvedValue(undefined);

    const html = renderToStaticMarkup(await MemorySettings());

    expect(html).toContain("Refresh the page once");
    expect(listMemoriesMock).not.toHaveBeenCalled();
  });

  it("按分组展示记忆、删除按钮和清空按钮", async () => {
    visitorMock.mockResolvedValue("visitor-1");
    listMemoriesMock.mockResolvedValue([
      {
        id: "11111111-1111-4111-8111-111111111111",
        kind: "preference",
        text: "The person prefers short answers.",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        kind: "entity",
        text: "The person runs the support team.",
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        kind: "case",
        text: "The person handles order 4411.",
      },
    ]);

    const html = renderToStaticMarkup(await MemorySettings());

    expect(html).toContain("Preferences");
    expect(html).toContain("People, teams and systems");
    expect(html).toContain("Cases");
    expect(html).toContain("The person prefers short answers.");
    expect(html).toContain("The person runs the support team.");
    expect(html).toContain("The person handles order 4411.");
    expect(html).toContain("Forget everything");
    expect(html.match(/>Forget</g)).toHaveLength(3);
  });

  it("没有记忆时显示空状态", async () => {
    visitorMock.mockResolvedValue("visitor-1");
    listMemoriesMock.mockResolvedValue([]);

    const html = renderToStaticMarkup(await MemorySettings());

    expect(html).toContain("No memories yet.");
    expect(html).not.toContain("Forget everything");
  });
});
