import type { UIMessage } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getConversations,
  getServerConversations,
  subscribe,
  titleFromMessages,
  upsertConversation,
  upsertIntoList,
  type Conversation,
} from "./conversations";

function userMessage(text: string): UIMessage {
  return {
    id: `m-${text.length}`,
    role: "user",
    parts: [{ type: "text", text }],
  } as unknown as UIMessage;
}

describe("titleFromMessages", () => {
  it("取第一条用户问题并折叠空白", () => {
    const title = titleFromMessages([
      userMessage("  What is   18% of 2450?  "),
    ]);
    expect(title).toBe("What is 18% of 2450?");
  });

  it("超长标题截断加省略号", () => {
    const title = titleFromMessages([userMessage("a".repeat(60))]);
    expect(title.endsWith("…")).toBe(true);
    expect(title.length).toBe(41);
  });

  it("没有用户文本时给默认名", () => {
    expect(titleFromMessages([])).toBe("New chat");
  });
});

describe("upsertIntoList", () => {
  it("新会话插到最前并按更新时间倒序", () => {
    const old: Conversation = {
      id: "old",
      title: "old",
      messages: [],
      updatedAt: 100,
    };

    const next = upsertIntoList([old], "new", [userMessage("hi")], 200);

    expect(next.map((c) => c.id)).toEqual(["new", "old"]);
    expect(next[0].title).toBe("hi");
  });

  it("更新已有会话时保留原标题并移到最前", () => {
    const a: Conversation = {
      id: "a",
      title: "First question",
      messages: [],
      updatedAt: 100,
    };
    const b: Conversation = {
      id: "b",
      title: "b",
      messages: [],
      updatedAt: 200,
    };

    const next = upsertIntoList(
      [b, a],
      "a",
      [userMessage("Second question")],
      300,
    );

    expect(next.map((c) => c.id)).toEqual(["a", "b"]);
    expect(next[0].title).toBe("First question");
    expect(next[0].updatedAt).toBe(300);
  });
});

describe("localStorage 单例", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
      clear: () => store.clear(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("服务端快照永远是空数组", () => {
    expect(getServerConversations()).toEqual([]);
  });

  it("upsert 后落 localStorage、能读回，并通知订阅者", () => {
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);

    const messages = [userMessage("Save a note")];
    const saved = upsertConversation("c1", messages);

    expect(listener).toHaveBeenCalled();
    expect(saved[0].id).toBe("c1");
    expect(store.get("workbot.conversations.v1")).toContain("Save a note");

    const read = getConversations();
    expect(read[0].title).toBe("Save a note");
    // 原始字符串没变时返回同一引用，避免 useSyncExternalStore 死循环。
    expect(getConversations()).toBe(read);

    unsubscribe();
  });
});
