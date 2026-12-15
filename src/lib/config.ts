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
 */
export function databaseUrl(): string | undefined {
  return process.env.DATABASE_URL;
}

/**
 * PostHog 项目 API key。可选项：未配置时埋点静默跳过。
 * 与其他运行时变量一样在调用时读取，便于测试注入。
 */
export function posthogKey(): string | undefined {
  return process.env.POSTHOG_KEY;
}
