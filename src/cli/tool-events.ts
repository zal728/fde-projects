import type { ToolCallInfo, ToolStartInfo } from "../lib/providers";

const MAX_ARGUMENTS_LENGTH = 500;
const MAX_ERROR_LENGTH = 500;

function stringifyInput(input: unknown): string {
  if (typeof input === "string") return input;

  try {
    return JSON.stringify(input);
  } catch {
    return String(input);
  }
}

function truncate(text: string, maxLength: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength)}…`;
}

function paint(code: string, text: string, color: boolean): string {
  return color ? `\u001b[${code}m${text}\u001b[0m` : text;
}

export function formatToolStart(call: ToolStartInfo, color = false): string {
  const args = truncate(stringifyInput(call.input), MAX_ARGUMENTS_LENGTH);
  return paint("90", `⚙ ${call.name} ${args}`, color);
}

export function formatToolError(call: ToolCallInfo, color = false): string {
  const firstLine = truncate(call.output, MAX_ERROR_LENGTH);
  return paint("31", `  ↳ ${call.name} failed: ${firstLine}`, color);
}
