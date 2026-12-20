import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("./src", import.meta.url));

export default defineConfig({
  test: {
    // 只接管 "@/..." 这种路径，不会误伤 @base-ui/react 这类包名
    alias: { "@/": `${src}/` },
    setupFiles: ["./src/test/setup.ts"],
    // Windows 上多个测试文件同时首次启动内存 PGlite 时，默认 5 秒可能不够。
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // live 测试打真实模型 API、需要 key，普通离线套件不收集它们
    exclude: ["**/node_modules/**", "**/dist/**", "**/*.live.test.ts"],
  },
});
