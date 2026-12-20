import { defineConfig } from "vitest/config";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// 独立的“真实 API”测试配置：只收 *.live.test.ts，超时放宽到 3 分钟。
// 普通 pnpm test 用 vitest.config.mts，且明确排除 live 文件，保证离线、快速、不花钱。

// 6 行 .env.local 解析器：忽略空行/注释，去掉引号；不覆盖已存在的环境变量（CI 优先）。
function parseEnvFile(path: string): Record<string, string> {
  const env: Record<string, string> = {};
  try {
    const text = readFileSync(path, "utf8");
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      env[key] = value;
    }
  } catch {
    // 没有 .env.local 就算了，CI 靠真实环境变量。
  }
  return env;
}

const localEnv = parseEnvFile(
  fileURLToPath(new URL("./.env.local", import.meta.url)),
);

const src = fileURLToPath(new URL("./src", import.meta.url));

export default defineConfig({
  resolve: {
    alias: { "@/": `${src}/` },
  },
  test: {
    include: ["src/**/*.live.test.ts"],
    setupFiles: ["./src/test/setup.ts"],
    testTimeout: 180_000,
    env: localEnv,
  },
});
