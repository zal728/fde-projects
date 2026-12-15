import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import proxy, { config } from "./proxy";

function requestWithCookie(cookie?: string): NextRequest {
  return new NextRequest("http://localhost/requests/new", {
    headers: cookie ? { cookie } : {},
  });
}

describe("proxy", () => {
  it("没有 visitor cookie 时发放长期有效的 httpOnly cookie", () => {
    const response = proxy(requestWithCookie());
    const setCookie = response.headers.get("set-cookie") ?? "";

    expect(setCookie).toMatch(
      /^visitor=[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12};/i,
    );
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Path=/");
    const maxAge = Number(setCookie.match(/Max-Age=(\d+)/i)?.[1]);
    expect(maxAge).toBeGreaterThanOrEqual(60 * 60 * 24 * 365);
  });

  it("已有 visitor cookie 时不重复发放", () => {
    const response = proxy(requestWithCookie("visitor=existing"));
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("matcher 跳过 api、_next 与 favicon", () => {
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    expect(matcher.test("/requests/new")).toBe(true);
    expect(matcher.test("/api/requests")).toBe(false);
    expect(matcher.test("/_next/static/chunk.js")).toBe(false);
    expect(matcher.test("/favicon.ico")).toBe(false);
  });
});
