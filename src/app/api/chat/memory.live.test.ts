import { describe, expect, it, vi } from "vitest";

const liveState = vi.hoisted(() => ({
  visitor: `day10-live-${crypto.randomUUID()}`,
  afterWork: undefined as Promise<void> | undefined,
}));

vi.mock("@/lib/visitor", () => ({
  visitorId: async () => liveState.visitor,
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: (callback: () => unknown) => {
      liveState.afterWork = Promise.resolve()
        .then(callback)
        .then(() => undefined)
        .catch(() => undefined);
    },
  };
});

import { listMemories, forgetAll } from "@/lib/memory";

import { POST } from "./route";

const hasModelCredentials = Boolean(
  process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY,
);

describe.runIf(hasModelCredentials)("Day10 chat memory live route", () => {
  it("真实回复结束后把用户事实写入当前 visitor", async () => {
    try {
      const response = await POST(
        new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: `day10-live-${Date.now()}`,
            messages: [
              {
                id: "user-1",
                role: "user",
                parts: [
                  {
                    type: "text",
                    text: "I run the support team and I prefer very short answers. Please acknowledge briefly.",
                  },
                ],
              },
            ],
          }),
        }),
      );

      expect(response.status).toBe(200);
      await response.text();
      await liveState.afterWork;

      const deadline = Date.now() + 20_000;
      let memories = await listMemories(liveState.visitor);
      while (memories.length === 0 && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        memories = await listMemories(liveState.visitor);
      }

      expect(memories.length).toBeGreaterThan(0);
      expect(
        memories.some(
          (memory) => memory.kind === "preference" || memory.kind === "entity",
        ),
      ).toBe(true);
    } finally {
      await forgetAll(liveState.visitor);
    }
  }, 240_000);
});
