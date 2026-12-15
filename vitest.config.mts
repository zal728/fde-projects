import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("./src", import.meta.url));

export default defineConfig({
  test: {
    // 只接管 "@/..." 这种路径，不会误伤 @base-ui/react 这类包名
    alias: { "@/": `${src}/` },
    setupFiles: ["./src/test/setup.ts"],
  },
});
