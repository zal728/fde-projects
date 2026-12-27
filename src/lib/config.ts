/** 应用运行时配置形状。 */
export type AppConfig = {
  env: string;
  commit: string;
};

/**
 * 全项目唯一读取配置的模块，其他文件只从这里 import。
 *
 * APP_ENV 与 APP_COMMIT 不是手写进 .env 的变量：next.config.ts 在构建时算出
 * 「当前环境」和「本次构建所用的 commit」，再通过 env 字段内联进来。因此它们
 * 在运行时是常量，即使托管平台不注入任何 VERCEL_* 变量也能拿到真实 commit。
 *
 * 取值来源与兜底见 next.config.ts：平台注入 > CI 注入 > 本地 git > "local"。
 */
const env = process.env.APP_ENV || "local";
const commit = process.env.APP_COMMIT || "local";

export const config: AppConfig = { env, commit };

/**
 * 数据库连接地址。必须在调用时读取，不能在模块顶层缓存：
 * 测试的 setup 会在模块加载前设置 memory://，构建/运行平台也可能在启动后注入。
 *
 * 没配 DATABASE_URL 时按环境决定兜底：本地落文件 PGlite（`.data/pg`，本地开发最方便）；
 * 生产环境退回纯内存——托管平台的文件系统通常只读，文件 PGlite 建库会失败，
 * /api/health 会一直报 503。内存模式重启即清零，但至少是诚实的、可用的降级。
 */
export function databaseUrl(): string | undefined {
  const url = process.env.DATABASE_URL;
  if (url) return url;
  return env === "production" ? "memory://" : undefined;
}

/**
 * PostHog 项目 API key。可选项：未配置时埋点静默跳过。
 * 与其他运行时变量一样在调用时读取，便于测试注入。
 */
export function posthogKey(): string | undefined {
  return process.env.POSTHOG_KEY;
}

/** 网页聊天主模型覆盖；未配置时由 chat.ts 按厂商选择默认模型。 */
export function chatModelOverride(): string | undefined {
  return process.env.CHAT_MODEL?.trim() || undefined;
}

/** 记忆提取、摘要等后台小模型；兼容复用 Day 7 的 RESEARCH_SMALL_MODEL。 */
export function chatSmallModelOverride(): string | undefined {
  return (
    process.env.CHAT_SMALL_MODEL?.trim() ||
    process.env.RESEARCH_SMALL_MODEL?.trim() ||
    undefined
  );
}

/** 单次发送给模型的对话历史预算，默认 24000 tokens。 */
export function contextBudgetTokens(): number {
  const raw = Number(process.env.CONTEXT_BUDGET_TOKENS);
  return Number.isFinite(raw) && raw >= 1000 ? Math.floor(raw) : 24_000;
}
