import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Message } from "./message";

describe("Message", () => {
  it("用户消息渲染成气泡文本", () => {
    const html = renderToStaticMarkup(
      <Message
        message={
          {
            id: "u1",
            role: "user",
            parts: [{ type: "text", text: "What is 2+2?" }],
          } as never
        }
      />,
    );

    expect(html).toContain("What is 2+2?");
  });

  it("助手文本按 Markdown 渲染", () => {
    const html = renderToStaticMarkup(
      <Message
        message={
          {
            id: "a1",
            role: "assistant",
            parts: [{ type: "text", text: "The answer is **4**." }],
          } as never
        }
      />,
    );

    expect(html).toContain("<strong>4</strong>");
  });

  it("工具调用完成时显示工具名、输入和结果", () => {
    const html = renderToStaticMarkup(
      <Message
        message={
          {
            id: "a2",
            role: "assistant",
            parts: [
              {
                type: "tool-calculator",
                toolCallId: "call-1",
                state: "output-available",
                input: { expression: "1234 * 5678" },
                output: "7006652",
              },
            ],
          } as never
        }
      />,
    );

    expect(html).toContain("calculator");
    expect(html).toContain("1234 * 5678");
    expect(html).toContain("7006652");
  });

  it("工具失败时显示错误文本", () => {
    const html = renderToStaticMarkup(
      <Message
        message={
          {
            id: "a3",
            role: "assistant",
            parts: [
              {
                type: "tool-calculator",
                toolCallId: "call-2",
                state: "output-error",
                input: { expression: "1/0" },
                errorText: "Division by zero",
              },
            ],
          } as never
        }
      />,
    );

    expect(html).toContain("Division by zero");
    expect(html).toContain("调用失败");
  });
});
