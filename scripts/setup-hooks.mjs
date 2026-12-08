import { execFileSync } from "node:child_process";

// 让新克隆的仓库自动用上 .githooks 里的钩子。
// 不在 git 仓库里（比如 CI 只拿到打包产物）时静默跳过，不要让 install 失败。
try {
  execFileSync("git", ["config", "core.hooksPath", ".githooks"], {
    stdio: "ignore",
  });
} catch {
  // 忽略
}
