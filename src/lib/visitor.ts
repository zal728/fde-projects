import { cookies } from "next/headers";

export const VISITOR_COOKIE = "visitor";

/**
 * 读取当前请求的匿名访客 id。
 *
 * 网页请求由 proxy.ts 提前补发 cookie；直接调用 API 或单元测试没有 cookie
 * 上下文时返回 undefined。匿名调用不读不写记忆，避免把陌生人混进同一个桶。
 */
export async function visitorId(): Promise<string | undefined> {
  try {
    const value = (await cookies()).get(VISITOR_COOKIE)?.value?.trim();
    return value || undefined;
  } catch {
    return undefined;
  }
}
