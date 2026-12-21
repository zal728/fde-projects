import {
  isDynamicToolUIPart,
  isTextUIPart,
  isToolUIPart,
  type UIMessage,
} from "ai";

import { Markdown } from "./markdown";
import { ToolCall } from "./tool-call";

/** 一条消息：用户右对齐气泡；助手按 parts 分别渲染 Markdown 和工具面板。 */
export function Message({ message }: { message: UIMessage }) {
  if (message.role === "user") {
    const text = message.parts
      .filter(isTextUIPart)
      .map((part) => part.text)
      .join("");

    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-muted px-4 py-2.5 text-sm">
          {text}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {message.parts.map((part, index) => {
        if (isTextUIPart(part)) {
          return part.text ? (
            <Markdown key={index}>{part.text}</Markdown>
          ) : null;
        }

        if (isToolUIPart(part) || isDynamicToolUIPart(part)) {
          return <ToolCall key={index} part={part} />;
        }

        // 其他 part（推理、文件等）今天不渲染。
        return null;
      })}
    </div>
  );
}
