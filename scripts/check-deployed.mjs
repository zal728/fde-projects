#!/usr/bin/env node
import { execFileSync } from "node:child_process";

/**
 * 部署后自检：确认线上的 /api/health 与 /settings 指向同一个 commit，
 * 且这个 commit 就是你要部署的那一次。
 *
 * 用法：
 *   node scripts/check-deployed.mjs <部署地址> [期望的 commit 前 7 位]
 *
 * 地址可以带查询串（IGA Pages 的预览链接带 iga_token 校验参数），脚本会把
 * 查询串原样带到每个子请求上；不带的话平台会直接返回 401。
 *
 * 期望值省略时取本地 HEAD。退出码 0 表示全部通过，1 表示有未通过项。
 */

const TIMEOUT_MS = 15000;

function localHead() {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .trim()
      .slice(0, 7);
  } catch {
    return undefined;
  }
}

// 预览域名不直接放行带 token 的请求，而是先 Set-Cookie 再 307 跳到不带查询串的路径。
// fetch 不像浏览器那样保存 cookie，所以这里自己收、自己带，否则第二跳必然 401。
function mergeCookies(jar, setCookies) {
  const merged = new Map(jar.map((item) => [item.split("=")[0], item]));
  for (const item of setCookies) {
    merged.set(item.split("=")[0], item);
  }
  return [...merged.values()];
}

// IGA Pages 的 CDN 会按预渲染页的 s-maxage 把 HTML 缓存很久，且部署后不主动失效：
// 同一个预览域名下 /admin/settings 可能在部署后仍长期返回旧版页面（设置页已在
// next.config.ts 里加了 no-store，但已经缓存下来的旧条目不会自己消失，控制台也
// 刷不了预览域名）。跳转后的回源请求带一个随机查询参数，CDN 会当成新资源直接
// 回源，拿到当前部署真正返回的内容。每次运行换一个值，避免又被缓存。
const CACHE_BUSTER = `wb_verify=${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function fetchText(url) {
  let jar = [];
  let current = url;

  let hop = 0;
  while (hop < 5) {
    hop += 1;
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: jar.length > 0 ? { cookie: jar.join("; ") } : {},
    });

    jar = mergeCookies(jar, response.headers.getSetCookie());

    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      const next = new URL(location, current);
      // 只给已经被 307 剥掉查询串的回源请求加缓存破坏参数；第一跳的 iga_token 原样保留。
      if (!next.search) next.search = CACHE_BUSTER;
      current = next.href;
      continue;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.text();
  }

  throw new Error("跳转次数过多，放弃");
}

// /settings 把 commit 渲染在 <dd class="font-mono"> 里；流式注入时也可能只出现在 JSON 片段中。
function commitFromHtml(html) {
  const patterns = [
    /font-mono">([0-9a-z]{4,12})</i,
    /"children":"([0-9a-z]{7})"/i,
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match) return match[1];
  }
  return undefined;
}

async function main() {
  const rawBase = process.argv[2];
  if (!rawBase) {
    console.error(
      "✗ 缺少部署地址。用法：node scripts/check-deployed.mjs <部署地址>",
    );
    return 1;
  }

  let base;
  let search = "";
  try {
    const parsed = new URL(rawBase);
    base = parsed.origin + parsed.pathname.replace(/\/$/, "");
    search = parsed.search;
  } catch {
    console.error(`✗ 地址格式不正确：${rawBase}（要带 http:// 或 https://）`);
    return 1;
  }

  const expected = process.argv[3] ?? localHead() ?? "local";
  const results = [];

  let health;
  try {
    health = JSON.parse(await fetchText(`${base}/api/health${search}`));
  } catch (error) {
    console.error(`✗ 无法访问 ${base}/api/health${search}：${error.message}`);
    if (error.message.includes("401")) {
      console.error(
        "401 通常是预览链接缺少校验参数：把控制台弹窗里的完整地址（含 ?iga_token=...）整条粘进来。",
      );
    }
    return 1;
  }

  results.push({
    name: "健康检查",
    pass: health.status === "ok",
    detail: `status=${health.status} commit=${health.commit}`,
  });
  results.push({
    name: "commit 与期望一致",
    pass: health.commit === expected,
    detail: `线上 ${health.commit} / 期望 ${expected}`,
  });

  try {
    const shown = commitFromHtml(await fetchText(`${base}/settings${search}`));
    results.push({
      name: "设置页展示同一 commit",
      pass: shown === expected,
      detail: `页面 ${shown ?? "未找到"} / 期望 ${expected}`,
    });
  } catch (error) {
    console.error(`✗ 无法访问 ${base}/settings${search}：${error.message}`);
    return 1;
  }

  for (const item of results) {
    console.log(`${item.pass ? "✓" : "✗"} ${item.name} —— ${item.detail}`);
  }

  if (results.some((item) => !item.pass)) {
    console.error("\n有未通过项。");
    if (health.commit === "local") {
      console.error(
        "线上是 local：构建时没拿到 commit。确认部署跑的是最新提交，且构建环境能读到 .git。",
      );
    } else if (health.commit !== expected) {
      console.error(
        `线上是旧构建（${health.commit}）。到平台项目里重新部署一次，或再推一次提交触发。`,
      );
    }
    return 1;
  }

  if (expected === "local") {
    console.log(
      "\n注意：期望值取到了 local（不在 git 仓库里？），这次对比没有意义。",
    );
    return 1;
  }

  console.log(`\n全部通过：${base} 正在提供 ${expected} 这一次构建。`);
  return 0;
}

process.exitCode = await main();
