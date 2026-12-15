import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * APP_ENV 在 config.ts 里是模块级常量，所以每个用例都要先 resetModules 再 import，
 * 否则拿到的还是上一个用例算出来的 env。
 */
describe("databaseUrl", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("显式配置了连接串就用配置的", async () => {
    vi.stubEnv(
      "DATABASE_URL",
      "postgres://postgres:workbot@localhost:5432/workbot",
    );
    const { databaseUrl } = await import("./config");

    expect(databaseUrl()).toBe(
      "postgres://postgres:workbot@localhost:5432/workbot",
    );
  });

  it("生产环境没配连接串时退回内存，而不是文件 PGlite", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("DATABASE_URL", "");
    const { databaseUrl } = await import("./config");

    expect(databaseUrl()).toBe("memory://");
  });

  it("本地没配连接串时返回 undefined，让 db.ts 落文件 PGlite", async () => {
    vi.stubEnv("APP_ENV", "");
    vi.stubEnv("DATABASE_URL", "");
    const { databaseUrl } = await import("./config");

    expect(databaseUrl()).toBeUndefined();
  });
});
