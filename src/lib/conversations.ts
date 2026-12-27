// Day 8 会话历史：先存浏览器 localStorage，不进数据库。
// 组件通过 useSyncExternalStore 订阅；服务端永远拿到同一个空数组，
// 保证构建期/首帧 HTML 不包含某个用户的会话 id 或内容。
import type { UIMessage } from "ai";

/** 浏览器本地保存的一个会话及其消息。 */
export interface Conversation {
  id: string;
  title: string;
  messages: UIMessage[];
  updatedAt: number;
}

const STORAGE_KEY = "workbot.conversations.v1";
const TITLE_MAX_LENGTH = 40;

const EMPTY_CONVERSATIONS: Conversation[] = [];

let cachedRaw: string | null = null;
let cachedList: Conversation[] = EMPTY_CONVERSATIONS;
const listeners = new Set<() => void>();

/** 安全访问 localStorage；隐私模式或存储损坏时返回空实现。 */
function storage(): Storage | null {
  try {
    // 直接读 globalThis：浏览器有原生 localStorage；
    // 测试可以用 vi.stubGlobal 注入内存实现，node 下默认是 undefined。
    return globalThis.localStorage ?? null;
  } catch {
    // 隐私模式或被禁用时当作没有存储，聊天仍可在内存里用。
    return null;
  }
}

/** 从消息列表里取第一条用户问题当标题，截断；没有时给默认名。 */
export function titleFromMessages(messages: readonly UIMessage[]): string {
  for (const message of messages) {
    if (message.role !== "user") continue;
    for (const part of message.parts) {
      if (part.type === "text" && typeof part.text === "string") {
        const collapsed = part.text.replace(/\s+/g, " ").trim();
        if (collapsed) {
          return collapsed.length > TITLE_MAX_LENGTH
            ? `${collapsed.slice(0, TITLE_MAX_LENGTH)}…`
            : collapsed;
        }
      }
    }
  }
  return "New chat";
}

/** 纯函数：插入或更新一个会话并按最近更新倒序，方便单测。 */
export function upsertIntoList(
  list: readonly Conversation[],
  id: string,
  messages: UIMessage[],
  now: number,
): Conversation[] {
  const existing = list.find((conversation) => conversation.id === id);
  const title = existing?.title || titleFromMessages(messages);

  const next: Conversation = {
    id,
    title,
    messages,
    updatedAt: now,
  };

  return [next, ...list.filter((conversation) => conversation.id !== id)].sort(
    (a, b) => b.updatedAt - a.updatedAt,
  );
}

/** 读取并解析本地会话列表，损坏时降级为空数组。 */
function readFromStorage(): Conversation[] {
  const local = storage();
  if (!local) return EMPTY_CONVERSATIONS;

  const raw = local.getItem(STORAGE_KEY) ?? "";
  if (raw === cachedRaw) return cachedList;

  cachedRaw = raw;
  if (!raw) {
    cachedList = EMPTY_CONVERSATIONS;
    return cachedList;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    cachedList = Array.isArray(parsed)
      ? (parsed as Conversation[]).filter(
          (item) =>
            item && typeof item.id === "string" && Array.isArray(item.messages),
        )
      : EMPTY_CONVERSATIONS;
  } catch {
    // 存储内容损坏时不要让整个聊天页白屏，当作没有历史。
    cachedList = EMPTY_CONVERSATIONS;
  }

  return cachedList;
}

/** 把会话列表写入 localStorage，配额失败时不让界面崩溃。 */
function writeToStorage(list: Conversation[]): void {
  cachedList = list;
  cachedRaw = JSON.stringify(list);

  const local = storage();
  if (local) {
    try {
      local.setItem(STORAGE_KEY, cachedRaw);
    } catch {
      // 配额满或被禁用：本次内存状态仍可用，只是刷新后不保留。
    }
  }

  listeners.forEach((listener) => listener());
}

/** useSyncExternalStore 的订阅函数。 */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window !== "undefined") {
    /** 监听其他标签页触发的 storage 事件。 */
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        cachedRaw = null;
        listener();
      }
    };
    window.addEventListener("storage", onStorage);

    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }

  return () => {
    listeners.delete(listener);
  };
}

/** 浏览器端快照；原始字符串没变就返回同一个数组引用，避免无限重渲染。 */
export function getConversations(): Conversation[] {
  return readFromStorage();
}

/** 服务端和 hydration 首帧固定返回同一个空数组。 */
export function getServerConversations(): Conversation[] {
  return EMPTY_CONVERSATIONS;
}

/** 一整轮回复结束后保存（由页面在 status 回到 ready 时触发一次）。 */
export function upsertConversation(
  id: string,
  messages: UIMessage[],
): Conversation[] {
  const list = readFromStorage();
  const next = upsertIntoList(list, id, messages, Date.now());
  writeToStorage(next);
  return next;
}

/** 按 id 读取单个会话。 */
export function getConversation(id: string): Conversation | undefined {
  return readFromStorage().find((conversation) => conversation.id === id);
}
