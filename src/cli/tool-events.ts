import type { ToolCallInfo, ToolStartInfo } from "../lib/providers";

const MAX_ARGUMENTS_LENGTH = 500;
const MAX_ERROR_LENGTH = 500;

/** 把工具参数转成适合终端展示的短 JSON。 */
function stringifyInput(input: unknown): string {
  if (typeof input === "string") return input;

  try {
    return JSON.stringify(input);
  } catch {
    return String(input);
  }
}

/** 截断过长文本，避免一次工具输出刷屏。 */
function truncate(text: string, maxLength: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength)}…`;
}

/** 在支持颜色的终端里给文本加 ANSI 颜色。 */
function paint(code: string, text: string, color: boolean): string {
  return color ? `\u001b[${code}m${text}\u001b[0m` : text;
}

/** 格式化“开始调用工具”的提示行。 */
export function formatToolStart(call: ToolStartInfo, color = false): string {
  const args = truncate(stringifyInput(call.input), MAX_ARGUMENTS_LENGTH);
  return paint("90", `⚙ ${call.name} ${args}`, color);
}

/** 格式化工具失败信息，只保留用户能理解的错误摘要。 */
export function formatToolError(call: ToolCallInfo, color = false): string {
  const firstLine = truncate(call.output, MAX_ERROR_LENGTH);
  return paint("31", `  ↳ ${call.name} failed: ${firstLine}`, color);
}
