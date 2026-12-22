import { beforeEach, describe, expect, it, vi } from "vitest";

const visitorMock = vi.fn();
const forgetMock = vi.fn();
const forgetAllMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/cache", () => ({
  refresh: () => refreshMock(),
}));

vi.mock("@/lib/visitor", () => ({
  visitorId: () => visitorMock(),
}));

vi.mock("@/lib/memory", () => ({
  forget: (...args: unknown[]) => forgetMock(...args),
  forgetAll: (...args: unknown[]) => forgetAllMock(...args),
}));

import { forgetAllMemories, forgetMemory } from "./actions";

describe("settings actions", () => {
  beforeEach(() => {
    visitorMock.mockReset();
    forgetMock.mockReset();
    forgetAllMock.mockReset();
    refreshMock.mockReset();
  });

  it("按当前 visitor 删除单条记忆并刷新页面", async () => {
    visitorMock.mockResolvedValue("visitor-1");
    forgetMock.mockResolvedValue(true);

    await forgetMemory("11111111-1111-4111-8111-111111111111");

    expect(forgetMock).toHaveBeenCalledWith(
      "visitor-1",
      "11111111-1111-4111-8111-111111111111",
    );
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("没有 visitor 时不删除", async () => {
    visitorMock.mockResolvedValue(undefined);

    await forgetMemory("11111111-1111-4111-8111-111111111111");
    await forgetAllMemories();

    expect(forgetMock).not.toHaveBeenCalled();
    expect(forgetAllMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("清空当前 visitor 的全部记忆", async () => {
    visitorMock.mockResolvedValue("visitor-1");

    await forgetAllMemories();

    expect(forgetAllMock).toHaveBeenCalledWith("visitor-1");
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});
