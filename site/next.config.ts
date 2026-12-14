import type { NextConfig } from "next";

// 公开官网是个很薄的静态站：不需要 env 内联、不需要接口。
// 主应用的 next.config.ts 里那些构建身份解析的东西，这里一概不要。
const nextConfig: NextConfig = {
  // `next dev` 会往 site/AGENTS.md 末尾追一段官方提醒，每次都弄脏工作区。
  // 这目录的规矩已经手写好了，不需要它自动追加。
  agentRules: false,
  experimental: {
    // 同上：升级提醒也会被追进 AGENTS.md
    agentUpgrade: false,
  },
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
