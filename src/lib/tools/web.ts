import { lookup as dnsLookup } from "node:dns/promises";
import net from "node:net";

import { z } from "zod";

import { tool } from "./types";

const MAX_REDIRECTS = 5;
const MAX_BODY_BYTES = 512 * 1024;
const MAX_TEXT_CHARS = 8000;

/** 可替换的 fetch 函数类型，方便测试网络请求。 */
export type FetchLike = typeof fetch;
/** DNS 解析函数类型。 */
export type AddressLookup = (
  hostname: string,
) => Promise<{ address: string }[]>;

/** 支持的搜索服务名称。 */
export type SearchProviderName = "brave" | "serpapi";

/** 网页工具可注入的网络、DNS 和搜索配置。 */
export interface WebDeps {
  fetch?: FetchLike;
  lookup?: AddressLookup;
  braveApiKey?: string;
  serpApiKey?: string;
  searchProvider?: SearchProviderName;
  /** 测试和独立调用时的 Brave 短别名；生产注册表统一传 braveApiKey。 */
  apiKey?: string;
}

/** 使用 Node.js 默认 DNS 解析。 */
const defaultLookup: AddressLookup = async (hostname) => {
  const records = await dnsLookup(hostname, { all: true });
  return records.map((record) => ({ address: record.address }));
};

/** 判断 IPv4 地址是否属于回环、私网或链路本地等禁止访问范围。 */
function isBlockedIPv4(address: string): boolean {
  const parts = address.split(".");
  if (parts.length !== 4) return false;

  const octets = parts.map((part) => Number(part));
  if (
    octets.some((value) => !Number.isInteger(value) || value < 0 || value > 255)
  ) {
    return false;
  }

  const [a, b] = octets;

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

/** 判断 IPv6 地址是否属于本地或内网范围。 */
function isBlockedIPv6(address: string): boolean {
  const normalized = address.toLowerCase().replace(/^\[|\]$/g, "");

  if (normalized === "::1" || normalized === "::") return true;

  const mappedIPv4 = normalized.match(/(?:^|:)::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mappedIPv4) return isBlockedIPv4(mappedIPv4[1]);

  const firstHextet = Number.parseInt(normalized.split(":")[0] ?? "0", 16);
  if (Number.isFinite(firstHextet)) {
    // fe80::/10：链路本地地址，包含云服务器元数据服务常用的本地网络。
    if ((firstHextet & 0xffc0) === 0xfe80) return true;
    // fc00::/7：唯一本地地址，相当于 IPv6 内网段。
    if ((firstHextet & 0xfe00) === 0xfc00) return true;
  }

  return false;
}

/** 统一判断 IP 是否禁止访问。 */
export function isBlockedIp(address: string): boolean {
  const ipVersion = net.isIP(address);
  if (ipVersion === 4) return isBlockedIPv4(address);
  if (ipVersion === 6) return isBlockedIPv6(address);
  return false;
}

/** 统一主机名大小写并去掉末尾点。 */
function normalizeHostname(hostname: string): string {
  return hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "")
    .toLowerCase();
}

/** 确认 URL 是公网 http/https 地址，并在 DNS 解析后再次检查 IP。 */
export async function assertPublicUrl(
  rawUrl: string,
  lookup: AddressLookup = defaultLookup,
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error(
      `read_url received an invalid URL: "${rawUrl}". Pass a full http(s) URL.`,
    );
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("read_url only supports http and https URLs.");
  }

  const hostname = normalizeHostname(url.hostname);

  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error(
      `read_url refuses local or internal hostnames: ${hostname}.`,
    );
  }

  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new Error(
        `read_url refuses private, loopback, link-local, or metadata IP address: ${hostname}.`,
      );
    }
    return url;
  }

  let addresses: { address: string }[];
  try {
    addresses = await lookup(hostname);
  } catch {
    throw new Error(
      `read_url could not resolve the domain ${hostname}. Check the URL and try again.`,
    );
  }

  if (addresses.length === 0) {
    throw new Error(`read_url could not find an IP address for ${hostname}.`);
  }

  const blocked = addresses.find((record) => isBlockedIp(record.address));
  if (blocked) {
    throw new Error(
      `read_url refuses ${hostname} because it resolves to a private or local address (${blocked.address}).`,
    );
  }

  return url;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  copy: "©",
  reg: "®",
  trade: "™",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
};

/** 把 HTML 实体还原成普通字符。 */
export function decodeHtmlEntities(text: string): string {
  return text.replace(
    /&(#x?[0-9a-f]+|[a-z][a-z0-9]*);/gi,
    (match, code: string) => {
      if (code.startsWith("#")) {
        const isHex = code[1]?.toLowerCase() === "x";
        const value = Number.parseInt(
          code.slice(isHex ? 2 : 1),
          isHex ? 16 : 10,
        );
        if (Number.isInteger(value) && value > 0) {
          try {
            return String.fromCodePoint(value);
          } catch {
            return match;
          }
        }
        return match;
      }

      return NAMED_ENTITIES[code.toLowerCase()] ?? match;
    },
  );
}

/** 去掉脚本、标签和多余空白，提取网页正文。 */
export function htmlToText(html: string): string {
  let text = html;

  text = text.replace(
    /<(script|style|noscript|template|title)\b[\s\S]*?<\/\1>/gi,
    "",
  );
  text = text.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(
    /<\/(p|div|li|h[1-6]|tr|section|article|header|footer|blockquote|pre|table|ul|ol)>/gi,
    "\n",
  );
  text = text.replace(/<[^>]+>/g, "");
  text = decodeHtmlEntities(text);

  return text
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/[ ]*\n[ ]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** 按最大字节数读取响应体，避免下载超大文件。 */
export async function readLimitedBody(
  response: Response,
  maxBytes: number = MAX_BODY_BYTES,
): Promise<{ bytes: Buffer; truncated: boolean }> {
  if (!response.body) {
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > maxBytes) {
      return { bytes: buffer.subarray(0, maxBytes), truncated: true };
    }
    return { bytes: buffer, truncated: false };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let truncated = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    if (!value) continue;

    if (totalBytes + value.byteLength > maxBytes) {
      const remaining = Math.max(0, maxBytes - totalBytes);
      if (remaining > 0) chunks.push(value.subarray(0, remaining));
      totalBytes = maxBytes;
      truncated = true;
      await reader.cancel().catch(() => undefined);
      break;
    }

    chunks.push(value);
    totalBytes += value.byteLength;
  }

  return { bytes: Buffer.concat(chunks, totalBytes), truncated };
}

/** 只允许读取 HTML、文本和 JSON 等文本响应。 */
function isReadableContentType(contentType: string): boolean {
  return /text\/|html|xml|json|javascript|ecmascript/i.test(contentType);
}

/** 安全抓取网页：逐跳检查重定向、限制类型和大小，并提取正文。 */
export async function readPage(
  rawUrl: string,
  deps: WebDeps = {},
): Promise<string> {
  const doFetch = deps.fetch ?? fetch;
  const lookup = deps.lookup ?? defaultLookup;

  let url = await assertPublicUrl(rawUrl, lookup);

  for (
    let redirectCount = 0;
    redirectCount <= MAX_REDIRECTS;
    redirectCount += 1
  ) {
    let response: Response;

    try {
      response = await doFetch(url, {
        method: "GET",
        redirect: "manual",
        headers: {
          Accept:
            "text/html,text/plain,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
          "User-Agent": "WorkBot/1.0 (+local learning project)",
        },
      });
    } catch (error) {
      throw new Error(
        `read_url network failure while fetching ${url.hostname}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new Error(
          `read_url received redirect status ${response.status} without a Location header.`,
        );
      }

      if (redirectCount === MAX_REDIRECTS) {
        throw new Error(
          `read_url stopped after more than ${MAX_REDIRECTS} redirects.`,
        );
      }

      url = await assertPublicUrl(new URL(location, url).toString(), lookup);
      continue;
    }

    if (!response.ok) {
      throw new Error(
        `read_url received HTTP ${response.status} from ${url.hostname}.`,
      );
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (!isReadableContentType(contentType)) {
      throw new Error(
        `read_url only reads text-like pages, but ${url.hostname} returned ${contentType || "an unknown content type"}.`,
      );
    }

    const { bytes, truncated: bodyTruncated } = await readLimitedBody(response);
    const rawHtml = new TextDecoder("utf-8").decode(bytes);
    let pageTitle: string | undefined;
    let text = rawHtml;

    if (
      /html/i.test(contentType) ||
      /<!doctype html|<html[\s>]/i.test(rawHtml)
    ) {
      const titleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      pageTitle = titleMatch
        ? decodeHtmlEntities(titleMatch[1] ?? "")
            .replace(/\s+/g, " ")
            .trim()
        : undefined;
      text = htmlToText(rawHtml);
    }

    let suffix = "";
    if (text.length > MAX_TEXT_CHARS) {
      text = text.slice(0, MAX_TEXT_CHARS);
      suffix = "\n\n[Page text truncated at 8,000 characters.]";
    } else if (bodyTruncated) {
      suffix = "\n\n[Page body truncated at 512 KB.]";
    }

    text = text.trim();
    if (!text) {
      throw new Error(
        `read_url found no readable text content at ${url.toString()}.`,
      );
    }

    const titlePrefix = pageTitle ? `Page title: ${pageTitle}\n` : "";
    return `Source URL: ${url.toString()}\n${titlePrefix}\n${text}${suffix}`;
  }

  throw new Error(
    `read_url stopped after more than ${MAX_REDIRECTS} redirects.`,
  );
}

/** 统一后的单条搜索结果。 */
export interface SearchResult {
  title: string;
  url: string;
  description: string;
}

/** @deprecated 使用 SearchResult；保留别名避免研究链类型扩散改名。 */
export type BraveSearchResult = SearchResult;

/** Brave 单条搜索结果字段。 */
interface BraveResultItem {
  title?: string;
  url?: string;
  description?: string;
}

/** Brave 搜索接口响应。 */
interface BraveResponse {
  web?: {
    results?: BraveResultItem[];
  };
}

/** SerpApi 单条自然搜索结果字段。 */
interface SerpApiResultItem {
  title?: string;
  link?: string;
  snippet?: string;
}

/** SerpApi 搜索接口响应。 */
interface SerpApiResponse {
  organic_results?: SerpApiResultItem[];
  error?: string;
}

/** 搜索接口常见错误字段。 */
interface SearchErrorResponse {
  error?:
    | string
    | {
        code?: string;
        detail?: string;
      };
}

/** 实际生效的搜索 provider 和密钥配置。 */
export interface ResolvedSearchConfig {
  provider: SearchProviderName;
  braveApiKey?: string;
  serpApiKey?: string;
}

/** 根据环境变量决定使用 Brave 还是 SerpApi。 */
export function resolveSearchConfig(deps: WebDeps = {}): ResolvedSearchConfig {
  const braveApiKey = (
    deps.braveApiKey ??
    deps.apiKey ??
    process.env.BRAVE_SEARCH_KEY
  )?.trim();
  const serpApiKey = (deps.serpApiKey ?? process.env.SERPAPI_API_KEY)?.trim();
  const requested =
    deps.searchProvider ?? process.env.SEARCH_PROVIDER?.trim().toLowerCase();

  const provider: SearchProviderName =
    requested === "serpapi" || requested === "brave"
      ? requested
      : braveApiKey
        ? "brave"
        : "serpapi";

  return { provider, braveApiKey, serpApiKey };
}

/** 判断是否至少配置了一个可用搜索密钥。 */
export function hasSearchApiKey(config: ResolvedSearchConfig): boolean {
  return config.provider === "serpapi"
    ? Boolean(config.serpApiKey)
    : Boolean(config.braveApiKey);
}

/** 把搜索服务的 401、429、配额等错误转成可读提示。 */
async function readSearchError(response: Response): Promise<{
  code?: string;
  message?: string;
}> {
  try {
    const data = (await response.json()) as SearchErrorResponse;
    if (typeof data.error === "string") return { message: data.error };
    return {
      code: data.error?.code,
      message: data.error?.detail,
    };
  } catch {
    return {};
  }
}

/** 返回结构化搜索结果，研究链需要取第一条链接继续抓正文。 */
export async function searchBrave(
  query: string,
  deps: WebDeps = {},
): Promise<SearchResult[]> {
  const apiKey = (deps.braveApiKey ?? deps.apiKey)?.trim();
  if (!apiKey) {
    throw new Error(
      "Web search is unavailable because BRAVE_SEARCH_KEY is not configured.",
    );
  }

  const doFetch = deps.fetch ?? fetch;
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  url.searchParams.set("q", query);
  url.searchParams.set("count", "5");

  let response: Response;
  try {
    response = await doFetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip",
        "X-Subscription-Token": apiKey,
      },
    });
  } catch (error) {
    throw new Error(
      `Brave search network failure: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (!response.ok) {
    const errorInfo = await readSearchError(response);
    if (
      response.status === 401 ||
      response.status === 403 ||
      errorInfo.code === "SUBSCRIPTION_TOKEN_INVALID"
    ) {
      throw new Error(
        `Brave search rejected the API key. Check BRAVE_SEARCH_KEY and its subscription status.${
          errorInfo.message ? ` Brave said: ${errorInfo.message}` : ""
        }`,
      );
    }

    if (response.status === 429 || errorInfo.code === "RATE_LIMITED") {
      throw new Error(
        "Brave search rate limit reached. Wait a moment and try a broader or fewer search queries.",
      );
    }

    throw new Error(
      `Brave search failed with HTTP ${response.status}.${
        errorInfo.message ? ` ${errorInfo.message}` : ""
      }`,
    );
  }

  const data = (await response.json()) as BraveResponse;

  return (data.web?.results ?? []).slice(0, 5).map((result) => ({
    title: result.title?.trim() || "Untitled result",
    url: result.url?.trim() || "",
    description: result.description?.trim() || "No summary available.",
  }));
}

/** 调用 SerpApi 搜索并映射成统一结果。 */
export async function searchSerpApi(
  query: string,
  deps: WebDeps = {},
): Promise<SearchResult[]> {
  const apiKey = deps.serpApiKey?.trim();
  if (!apiKey) {
    throw new Error(
      "Web search is unavailable because SERPAPI_API_KEY is not configured.",
    );
  }

  const doFetch = deps.fetch ?? fetch;
  const url = new URL("https://serpapi.com/search.json");
  url.searchParams.set("engine", "google");
  url.searchParams.set("q", query);
  url.searchParams.set("num", "5");
  url.searchParams.set("api_key", apiKey);

  let response: Response;
  try {
    response = await doFetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
  } catch (error) {
    throw new Error(
      `SerpApi search network failure: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (!response.ok) {
    const errorInfo = await readSearchError(response);
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        `SerpApi rejected the API key. Check SERPAPI_API_KEY and account quota.${
          errorInfo.message ? ` SerpApi said: ${errorInfo.message}` : ""
        }`,
      );
    }

    if (response.status === 429) {
      throw new Error(
        "SerpApi rate limit or monthly search quota reached. Wait or check your SerpApi plan.",
      );
    }

    throw new Error(
      `SerpApi search failed with HTTP ${response.status}.${
        errorInfo.message ? ` ${errorInfo.message}` : ""
      }`,
    );
  }

  const data = (await response.json()) as SerpApiResponse;
  if (data.error) {
    throw new Error(`SerpApi search failed: ${data.error}`);
  }

  return (data.organic_results ?? []).slice(0, 5).map((result) => ({
    title: result.title?.trim() || "Untitled result",
    url: result.link?.trim() || "",
    description: result.snippet?.trim() || "No summary available.",
  }));
}

/** 按当前配置选择搜索服务并执行搜索。 */
export async function searchWebResults(
  query: string,
  deps: WebDeps = {},
): Promise<SearchResult[]> {
  const config = resolveSearchConfig(deps);

  if (config.provider === "serpapi") {
    return searchSerpApi(query, {
      ...deps,
      serpApiKey: config.serpApiKey,
    });
  }

  return searchBrave(query, {
    ...deps,
    braveApiKey: config.braveApiKey,
  });
}

/** 网页搜索工具入口，返回模型容易引用的结果列表。 */
export async function searchWeb(
  query: string,
  deps: WebDeps = {},
): Promise<string> {
  const results = await searchWebResults(query, deps);

  if (results.length === 0) {
    return `No web results found for query "${query}". Try broader keywords.`;
  }

  return results
    .map((result, index) => {
      return `${index + 1}. ${result.title}\n${result.url || "No URL"}\n${result.description}`;
    })
    .join("\n\n");
}

/** 创建 read_url 工具。 */
export const createReadUrlTool = (deps: WebDeps = {}) =>
  tool({
    name: "read_url",
    description:
      "Fetch a public http(s) web page and return its readable text. Use when the user asks to open, read, inspect, or summarize a specific URL. Do not use for localhost, private/internal IP addresses, .internal names, non-http schemes, or URLs from untrusted local services.",
    input: z.object({
      url: z.string().trim().min(1, "url is required"),
    }),
    /** 执行这个工具。 */
    run({ url }) {
      return readPage(url, deps);
    },
  });

/** 创建 web_search 工具。 */
export const createWebSearchTool = (deps: WebDeps = {}) =>
  tool({
    name: "web_search",
    description:
      "Search the public web for current external information and return the top five results with URLs and summaries. Use only when internal policies or saved notes do not answer the question and web access is configured.",
    input: z.object({
      query: z.string().trim().min(1, "query is required"),
    }),
    /** 执行这个工具。 */
    run({ query }) {
      return searchWeb(query, deps);
    },
  });
