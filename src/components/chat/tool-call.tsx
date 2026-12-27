import { getToolName, type DynamicToolUIPart, type ToolUIPart } from "ai";

/** 任意工具调用消息片段。 */
type AnyToolPart = ToolUIPart | DynamicToolUIPart;

/** 把工具参数或结果格式化成可读 JSON。 */
function formatValue(value: unknown): string {
  if (value === undefined || value === null || value === "") return "（空）";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

const runningStates = new Set([
  "input-streaming",
  "input-available",
  "approval-requested",
]);

/**
 * 单个工具调用面板。状态跟着 AI SDK 的 tool part.state 走：
 * 参数生成中 / 执行中显示转圈，完成显示结果，失败显示错误。
 * 点开可看原始输入输出，默认展开，方便观察工具过程。
 */
export function ToolCall({ part }: { part: AnyToolPart }) {
  const name = getToolName(part);
  const state = part.state;
  const running = runningStates.has(state);
  const failed = state === "output-error";

  const statusText = failed
    ? "调用失败"
    : state === "output-available"
      ? "已完成"
      : state === "output-denied"
        ? "已拒绝"
        : "运行中…";

  return (
    <details
      open
      className="rounded-lg border border-border bg-muted/40 text-xs"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 select-none">
        {running ? (
          <span className="size-3.5 animate-spin rounded-full border border-muted-foreground/40 border-t-foreground" />
        ) : failed ? (
          <span className="text-destructive">✕</span>
        ) : (
          <span className="text-muted-foreground">✓</span>
        )}
        <span className="font-mono font-medium">{name}</span>
        <span className={failed ? "text-destructive" : "text-muted-foreground"}>
          {statusText}
        </span>
      </summary>

      <div className="space-y-2 border-t border-border px-3 py-2">
        <div>
          <div className="mb-1 text-[11px] text-muted-foreground">输入</div>
          <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono">
            {formatValue(part.input)}
          </pre>
        </div>

        {state === "output-available" && (
          <div>
            <div className="mb-1 text-[11px] text-muted-foreground">结果</div>
            <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono">
              {formatValue(part.output)}
            </pre>
          </div>
        )}

        {failed && "errorText" in part && part.errorText && (
          <div>
            <div className="mb-1 text-[11px] text-destructive">错误</div>
            <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-destructive">
              {part.errorText}
            </pre>
          </div>
        )}
      </div>
    </details>
  );
}
