#!/usr/bin/env node
import { execFileSync } from "node:child_process";

/**
 * 部署后自检：确认线上的 /api/health 与 /settings 指向同一个 commit，
 * 且这个 commit 就是你要部署的那一次。
 *
 * 用法：
 *   node scripts/check-deployed.mjs <部署地址> [期望的 commit 前 7 位]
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

async function fetchText(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "user-agent": "workbot-deploy-check", connection: "close" },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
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
  try {
    const parsed = new URL(rawBase);
    base = parsed.origin + parsed.pathname.replace(/\/$/, "");
  } catch {
    console.error(`✗ 地址格式不正确：${rawBase}（要带 http:// 或 https://）`);
    return 1;
  }

  const expected = process.argv[3] ?? localHead() ?? "local";
  const results = [];

  let health;
  try {
    health = JSON.parse(await fetchText(`${base}/api/health`));
  } catch (error) {
    console.error(`✗ 无法访问 ${base}/api/health：${error.message}`);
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
    const shown = commitFromHtml(await fetchText(`${base}/settings`));
    results.push({
      name: "设置页展示同一 commit",
      pass: shown === expected,
      detail: `页面 ${shown ?? "未找到"} / 期望 ${expected}`,
    });
  } catch (error) {
    console.error(`✗ 无法访问 ${base}/settings：${error.message}`);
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
