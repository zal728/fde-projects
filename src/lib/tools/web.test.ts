import { describe, expect, it, vi } from "vitest";

import {
  htmlToText,
  isBlockedIp,
  readLimitedBody,
  readPage,
  searchSerpApi,
  searchWeb,
  searchWebResults,
} from "./web";

const publicLookup = async () => [{ address: "93.184.216.34" }];

describe("readPage security", () => {
  it("blocks non-http(s), localhost, metadata IPs, and private DNS results", async () => {
    const fetchMock = vi.fn();

    await expect(
      readPage("ftp://example.com/file", { fetch: fetchMock }),
    ).rejects.toThrow(/only supports http/i);
    await expect(
      readPage("http://localhost/admin", { fetch: fetchMock }),
    ).rejects.toThrow(/local or internal/i);
    await expect(
      readPage("http://127.0.0.1/admin", { fetch: fetchMock }),
    ).rejects.toThrow(/private, loopback/i);
    await expect(
      readPage("http://169.254.169.254/latest/meta-data", { fetch: fetchMock }),
    ).rejects.toThrow(/private, loopback/i);
    await expect(
      readPage("http://internal.example.test", {
        fetch: fetchMock,
        lookup: async () => [{ address: "10.0.0.8" }],
      }),
    ).rejects.toThrow(/resolves to a private/i);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("recognizes private IPv4 and IPv6 ranges", () => {
    expect(isBlockedIp("10.1.2.3")).toBe(true);
    expect(isBlockedIp("172.16.0.1")).toBe(true);
    expect(isBlockedIp("192.168.1.1")).toBe(true);
    expect(isBlockedIp("100.64.0.1")).toBe(true);
    expect(isBlockedIp("fe80::1")).toBe(true);
    expect(isBlockedIp("fd00::1")).toBe(true);
    expect(isBlockedIp("93.184.216.34")).toBe(false);
  });

  it("follows manual redirects and validates every hop", async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/old")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://example.com/new" },
        });
      }
      return new Response("<p>new page</p>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    });

    const text = await readPage("https://example.com/old", {
      fetch: fetchMock as unknown as typeof fetch,
      lookup: publicLookup,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(text).toContain("new page");
  });
});

describe("readPage content limits", () => {
  it("strips scripts/styles and decodes entities", () => {
    const text = htmlToText(`
      <html>
        <head><style>.x { color: red; }</style><script>alert(1)</script></head>
        <body><h1>Refunds</h1><p>Up to $200 &amp; store credit.</p></body>
      </html>
    `);

    expect(text).toContain("Refunds");
    expect(text).toContain("Up to $200 & store credit.");
    expect(text).not.toContain("alert(1)");
    expect(text).not.toContain("color: red");
  });

  it("extracts the HTML title as an explicit field", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          "<html><head><title>Example Domain</title></head><body><h1>Example Domain</h1></body></html>",
          { headers: { "content-type": "text/html" } },
        ),
    );

    const text = await readPage("https://example.com", {
      fetch: fetchMock as unknown as typeof fetch,
      lookup: publicLookup,
    });

    expect(text).toContain("Page title: Example Domain");
  });

  it("stops reading after the 512 KB body cap", async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(600 * 1024).fill(97));
        controller.close();
      },
    });

    const response = new Response(stream, {
      headers: { "content-type": "text/plain" },
    });

    const body = await readLimitedBody(response, 512 * 1024);
    expect(body.truncated).toBe(true);
    expect(body.bytes.byteLength).toBe(512 * 1024);
  });

  it("caps extracted page text at 8,000 characters", async () => {
    const longParagraph = `<p>${"a".repeat(20_000)}</p>`;
    const fetchMock = vi.fn(
      async () =>
        new Response(`<html><body>${longParagraph}</body></html>`, {
          headers: { "content-type": "text/html" },
        }),
    );

    const text = await readPage("https://example.com/long", {
      fetch: fetchMock as unknown as typeof fetch,
      lookup: publicLookup,
    });

    expect(text.length).toBeLessThan(8_200);
    expect(text).toContain("8,000 characters");
  });
});

describe("searchWeb", () => {
  it("sends the Brave key and formats the first five results", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        web: {
          results: [
            {
              title: "Refund policy",
              url: "https://example.com/refunds",
              description: "Agents can approve $200.",
            },
          ],
        },
      }),
    );

    const output = await searchWeb("refund limit", {
      apiKey: "test-key",
      fetch: fetchMock as unknown as typeof fetch,
    });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      URL,
      RequestInit,
    ];
    expect(url.toString()).toContain("api.search.brave.com");
    expect(url.searchParams.get("count")).toBe("5");
    expect(init.headers).toMatchObject({ "X-Subscription-Token": "test-key" });
    expect(output).toContain("Refund policy");
    expect(output).toContain("https://example.com/refunds");
    expect(output).toContain("$200");
  });

  it("gives a readable error for invalid keys", async () => {
    const fetchMock = vi.fn(
      async () => new Response("forbidden", { status: 401 }),
    );

    await expect(
      searchWeb("query", {
        apiKey: "bad",
        fetch: fetchMock as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/rejected the API key/i);
  });

  it("maps Brave 422 token errors to an API key error", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json(
        {
          error: {
            code: "SUBSCRIPTION_TOKEN_INVALID",
            detail: "The provided subscription token is invalid.",
          },
        },
        { status: 422 },
      ),
    );

    await expect(
      searchWeb("query", {
        braveApiKey: "bad",
        fetch: fetchMock as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/rejected the API key.*invalid/i);
  });

  it("requests SerpApi Google results and maps organic_results", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        organic_results: [
          {
            title: "Refund policy",
            link: "https://example.com/refunds",
            snippet: "Agents can approve $200.",
          },
        ],
      }),
    );

    const results = await searchSerpApi("refund limit", {
      serpApiKey: "serp-test-key",
      fetch: fetchMock as unknown as typeof fetch,
    });

    const [url] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.hostname).toBe("serpapi.com");
    expect(url.searchParams.get("engine")).toBe("google");
    expect(url.searchParams.get("q")).toBe("refund limit");
    expect(url.searchParams.get("num")).toBe("5");
    expect(url.searchParams.get("api_key")).toBe("serp-test-key");
    expect(results).toEqual([
      {
        title: "Refund policy",
        url: "https://example.com/refunds",
        description: "Agents can approve $200.",
      },
    ]);
  });

  it("chooses SerpApi when explicitly selected or only SerpApi key exists", async () => {
    const braveFetch = vi.fn();
    const serpFetch = vi.fn(async () => Response.json({ organic_results: [] }));

    await searchWebResults("query", {
      braveApiKey: "brave-key",
      serpApiKey: "serp-key",
      searchProvider: "serpapi",
      fetch: serpFetch as unknown as typeof fetch,
    });

    expect(serpFetch).toHaveBeenCalledOnce();
    const serpUrl = (serpFetch.mock.calls[0] as unknown as [URL])[0];
    expect(String(serpUrl)).toContain("serpapi.com");
    expect(braveFetch).not.toHaveBeenCalled();

    const onlySerpFetch = vi.fn(async () =>
      Response.json({ organic_results: [] }),
    );
    await searchWebResults("query", {
      serpApiKey: "serp-key",
      fetch: onlySerpFetch as unknown as typeof fetch,
    });
    const onlySerpUrl = (onlySerpFetch.mock.calls[0] as unknown as [URL])[0];
    expect(String(onlySerpUrl)).toContain("serpapi.com");
  });

  it("surfaces SerpApi error messages", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ error: "Invalid API key." }, { status: 401 }),
    );

    await expect(
      searchSerpApi("query", {
        serpApiKey: "bad",
        fetch: fetchMock as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/SerpApi rejected the API key.*Invalid API key/i);
  });
});
