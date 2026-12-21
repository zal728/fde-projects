// 真实模型冒烟：走 .env.local 里的 DeepSeek Anthropic 兼容端点。
// 只被 pnpm test:live 收集（vitest.live.config.ts），普通 pnpm test 不跑、不花钱。
import { describe, expect, it } from "vitest";

import { POST } from "./route";

process.env.CHAT_MODEL ||= "deepseek-flash";

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/chat live", () => {
  it("计算 1234 * 5678 时在流里调用 calculator 并给出 7006652", async () => {
    const response = await POST(
      jsonRequest({
        id: "live-chat-1",
        messages: [
          {
            id: "m1",
            role: "user",
            parts: [
              {
                type: "text",
                text: "What is 1234 * 5678? Use the calculator tool.",
              },
            ],
          },
        ],
      }),
    );

    expect(response.status).toBe(200);
    const stream = await response.text();

    // 工具名出现在工具调用 chunk 里。
    expect(stream).toContain("calculator");
    // 最终答案可能带千分位逗号。
    expect(stream).toMatch(/7[,]?006[,]?652/);
  }, 180_000);
});
