import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

/**
 * 构建身份解析。
 *
 * 各托管平台注入的变量名不同：Vercel 注入 VERCEL_*，IGA Pages 之类不注入任何
 * 提交信息。所以这里在**构建期**把「环境」和「构建所用的 commit」算好，再通过
 * next.config 的 env 字段内联进产物；业务代码只读 APP_ENV / APP_COMMIT。
 *
 * commit 的取值顺序：平台注入 → CI 注入 → git 命令 → 直接读 .git/HEAD → "local"。
 * 后两级是为了应对构建镜像里没有 git 可执行文件、但仓库确实带 .git 的情况。
 * 任何一级失败都只是继续往下退，绝不让构建失败。
 */

const COMMIT_ENV_NAMES = [
  "VERCEL_GIT_COMMIT_SHA",
  "GITHUB_SHA",
  "CI_COMMIT_SHA",
  "COMMIT_SHA",
];

function fromEnv(): string | undefined {
  for (const name of COMMIT_ENV_NAMES) {
    const value = process.env[name];
    if (value) return value;
  }
  return undefined;
}

function fromGitCommand(): string | undefined {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return undefined;
  }
}

// 没有 git 可执行文件时，退回直接读 .git。兼容分支引用与 detached HEAD 两种形态。
function fromGitDirectory(): string | undefined {
  try {
    const gitDir = join(process.cwd(), ".git");
    const head = readFileSync(join(gitDir, "HEAD"), "utf8").trim();
    if (!head.startsWith("ref:")) return head;
    return readFileSync(join(gitDir, head.slice(4).trim()), "utf8").trim();
  } catch {
    return undefined;
  }
}

function resolveCommit(): string {
  const sha = fromEnv() ?? fromGitCommand() ?? fromGitDirectory();
  return sha ? sha.slice(0, 7) : "local";
}

function resolveEnv(): string {
  return process.env.VERCEL_ENV || process.env.APP_ENV || "local";
}

// Cache Components 与 Partial Prefetching 是 Next.js 16 的新渲染模型。
// 部分托管平台（如 IGA Pages / EdgeOne）的 Next.js 适配器尚未适配它，
// 在平台上设置 NEXT_CACHE_COMPONENTS=off 即可在不改代码的情况下退回旧模型。
// Partial Prefetching 依赖 Cache Components，关闭后者时必须一并关闭。
const cacheComponents = process.env.NEXT_CACHE_COMPONENTS !== "off";
const nextConfig: NextConfig = {
  cacheComponents,
  partialPrefetching:
    cacheComponents && process.env.NEXT_PARTIAL_PREFETCHING !== "off",
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  /**
   * 设置页的用途就是"现在跑的是哪次构建"，但它被预渲染成静态页，默认响应头是
   * `Cache-Control: s-maxage=31536000`。IGA Pages 的 CDN 照这个把 HTML 缓存一年，
   * 而且部署后不主动失效——结果新部署上线了，访问 /admin/settings 还是旧 commit。
   * 这两页明确禁止缓存，其余页面保持默认。
   */
  async headers() {
    return [
      {
        source: "/admin/settings",
        headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }],
      },
      {
        source: "/settings",
        headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }],
      },
    ];
  },
  env: {
    APP_COMMIT: resolveCommit(),
    APP_ENV: resolveEnv(),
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
