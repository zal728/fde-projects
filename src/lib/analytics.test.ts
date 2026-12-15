import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  afterCallbacks: [] as Array<() => unknown>,
  visitorId: undefined as string | undefined,
  cookiesCalls: 0,
}));

vi.mock("next/server", () => ({
  after: (callback: () => unknown) => {
    state.afterCallbacks.push(callback);
  },
}));

vi.mock("next/headers", () => ({
  cookies: async () => {
    state.cookiesCalls += 1;
    return {
      get: (name: string) =>
        name === "visitor" && state.visitorId !== undefined
          ? { name, value: state.visitorId }
          : undefined,
    };
  },
}));

import { Track, track } from "./analytics";

const initialPosthogKey = process.env.POSTHOG_KEY;

beforeEach(() => {
  state.afterCallbacks.length = 0;
  state.visitorId = "visitor-123";
  state.cookiesCalls = 0;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  if (initialPosthogKey === undefined) {
    delete process.env.POSTHOG_KEY;
  } else {
    process.env.POSTHOG_KEY = initialPosthogKey;
  }
});

describe("track", () => {
  it("没有 POSTHOG_KEY 时不发请求也不安排 after 回调", async () => {
    vi.stubEnv("POSTHOG_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await track("request_viewed", { requestId: "req-1" });

    expect(state.afterCallbacks).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("有 POSTHOG_KEY 时在 after 回调里 POST 到 PostHog 且请求体形状正确", async () => {
    vi.stubEnv("POSTHOG_KEY", "phc_test_key");
    const fetchMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("fetch", fetchMock);

    await track("request_submitted", {
      requestId: "req-1",
      team: "finance",
      priority: "high",
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(state.afterCallbacks).toHaveLength(1);

    const cookiesCallsBeforeAfter = state.cookiesCalls;
    await Promise.resolve(state.afterCallbacks[0]());

    expect(state.cookiesCalls).toBe(cookiesCallsBeforeAfter);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://us.i.posthog.com/i/v0/e/");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toBe(
      "application/json",
    );

    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).toEqual({
      api_key: "phc_test_key",
      event: "request_submitted",
      distinct_id: "visitor-123",
      properties: {
        requestId: "req-1",
        team: "finance",
        priority: "high",
      },
      timestamp: expect.any(String),
    });
    expect(Object.keys(body).sort()).toEqual([
      "api_key",
      "distinct_id",
      "event",
      "properties",
      "timestamp",
    ]);
  });
});

describe("Track", () => {
  it("读取 visitor cookie 后发送 request_form_viewed", async () => {
    vi.stubEnv("POSTHOG_KEY", "phc_test_key");
    const fetchMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("fetch", fetchMock);

    expect(await Track()).toBeNull();
    expect(state.afterCallbacks).toHaveLength(1);

    await Promise.resolve(state.afterCallbacks[0]());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      api_key: "phc_test_key",
      event: "request_form_viewed",
      distinct_id: "visitor-123",
      properties: {},
    });
  });
});
