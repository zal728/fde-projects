import { beforeEach, describe, expect, it, vi } from "vitest";

const cookiesMock = vi.fn();

vi.mock("next/headers", () => ({
  cookies: () => cookiesMock(),
}));

import { visitorId } from "./visitor";

describe("visitorId", () => {
  beforeEach(() => {
    cookiesMock.mockReset();
  });

  it("返回 visitor cookie", async () => {
    cookiesMock.mockResolvedValue({
      get: (name: string) =>
        name === "visitor" ? { value: "visitor-1" } : undefined,
    });

    await expect(visitorId()).resolves.toBe("visitor-1");
  });

  it("没有 cookie 时返回 undefined", async () => {
    cookiesMock.mockResolvedValue({ get: () => undefined });

    await expect(visitorId()).resolves.toBeUndefined();
  });

  it("没有请求上下文时返回 undefined", async () => {
    cookiesMock.mockRejectedValue(new Error("outside request"));

    await expect(visitorId()).resolves.toBeUndefined();
  });
});
