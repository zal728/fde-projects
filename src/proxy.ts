import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const VISITOR_COOKIE = "visitor";
const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

/**
 * 给每个没有 visitor cookie 的访客发一个长期有效的 httpOnly 标识。
 * 同一个请求里也把新 cookie 转发给服务端组件，保证首次浏览事件的
 * distinct_id 与后续提交事件一致。
 */
export default function proxy(request: NextRequest) {
  if (request.cookies.has(VISITOR_COOKIE)) {
    return NextResponse.next();
  }

  const visitorId = crypto.randomUUID();
  const headers = new Headers(request.headers);
  const existingCookie = headers.get("cookie");
  headers.set(
    "cookie",
    existingCookie
      ? `${existingCookie}; ${VISITOR_COOKIE}=${visitorId}`
      : `${VISITOR_COOKIE}=${visitorId}`,
  );

  const response = NextResponse.next({ request: { headers } });
  response.cookies.set({
    name: VISITOR_COOKIE,
    value: visitorId,
    httpOnly: true,
    path: "/",
    maxAge: ONE_YEAR_IN_SECONDS,
    sameSite: "lax",
  });
  return response;
}

export const config = {
  matcher: ["/((?!api|_next|favicon.ico).*)"],
};
