import type { NextConfig } from "next";

// 公开官网是个很薄的静态站：不需要 env 内联、不需要接口。
// 主应用的 next.config.ts 里那些构建身份解析的东西，这里一概不要。
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
