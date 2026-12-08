import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// 从仓库根算起，避免在别的目录运行时静默通过
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EXAMPLE = join(root, ".env.example");
const LOCAL_FILES = [".env.local", ".env"].map((name) => join(root, name));

// 从 .env 风格的文件里读出变量名（跳过注释和空行，不关心值）
function readKeys(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => line.split("=")[0].trim());
}

if (!existsSync(EXAMPLE)) {
  console.log("· 没找到 .env.example，跳过环境变量检查");
  process.exit(0);
}

const required = readKeys(EXAMPLE);
const local = LOCAL_FILES.flatMap(readKeys).filter((name) => name !== "");
const localNames = new Set(local);

if (required.length === 0) {
  console.log("· .env.example 没有声明必填变量，无需检查");
  process.exit(0);
}

const missing = required.filter(
  (name) => !(name in process.env) && !localNames.has(name),
);

if (missing.length > 0) {
  console.log(`✗ 缺少 ${missing.length} 个环境变量：${missing.join(", ")}`);
  process.exit(1);
}

console.log(`✓ ${required.length} 个环境变量均已设置：${required.join(", ")}`);
