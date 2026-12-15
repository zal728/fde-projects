import { cookies } from "next/headers";
import { after } from "next/server";

import { posthogKey } from "./config";

const POSTHOG_CAPTURE_URL = "https://us.i.posthog.com/i/v0/e/";
const VISITOR_COOKIE = "visitor";

export type AnalyticsProperties = Record<
  string,
  string | number | boolean | null
>;

/**
 * 在响应发送后上报一个 PostHog 事件。
 *
 * 无 POSTHOG_KEY 时静默跳过；有 key 时先读取 visitor cookie，再把值传进
 * after() 闭包——after 回调里不能再调用 cookies()。properties 只放记录标识。
 */
export async function track(
  event: string,
  properties: AnalyticsProperties = {},
  visitorId?: string,
): Promise<void> {
  const apiKey = posthogKey();
  if (!apiKey) return;

  const distinctId =
    visitorId ?? (await cookies()).get(VISITOR_COOKIE)?.value ?? "anonymous";

  after(async () => {
    try {
      await fetch(POSTHOG_CAPTURE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: apiKey,
          event,
          distinct_id: distinctId,
          properties,
          timestamp: new Date().toISOString(),
        }),
      });
    } catch {
      // 埋点失败不应影响业务响应。
    }
  });
}

/**
 * 服务端组件：记录请求表单页浏览。读取 cookies 是请求期行为，
 * 因此调用方必须把它放在 Suspense 边界内。
 */
export async function Track(): Promise<null> {
  const visitorId = (await cookies()).get(VISITOR_COOKIE)?.value;
  await track("request_form_viewed", {}, visitorId);
  return null;
}
