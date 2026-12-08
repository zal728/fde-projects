import type { NextConfig } from "next";

// Cache Components 与 Partial Prefetching 是 Next.js 16 的新渲染模型。
// 部分托管平台（如 IGA Pages / EdgeOne）的 Next.js 适配器尚未适配它，
// 在平台上设置 NEXT_CACHE_COMPONENTS=off 即可在不改代码的情况下退回旧模型。
const nextConfig: NextConfig = {
  cacheComponents: process.env.NEXT_CACHE_COMPONENTS !== "off",
  partialPrefetching: process.env.NEXT_PARTIAL_PREFETCHING !== "off",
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
