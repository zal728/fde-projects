import { existsSync, readFileSync } from "node:fs";

// 从 .env 风格的文件里读出变量名（跳过注释和空行，不关心值）
function readKeys(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => line.split("=")[0].trim());
}

const required = readKeys(".env.example");
const local = readKeys(".env.local");

if (required.length === 0) {
  console.log("· .env.example 没有声明必填变量，无需检查");
  process.exit(0);
}

const missing = required.filter(
  (name) => !(name in process.env) && !local.includes(name),
);

if (missing.length > 0) {
  console.log(`✗ 缺少 ${missing.length} 个环境变量：${missing.join(", ")}`);
  process.exit(1);
}

console.log(`✓ ${required.length} 个环境变量均已设置：${required.join(", ")}`);
