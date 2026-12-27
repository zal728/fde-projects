// Day 7 第三部分：把一个复杂研究问题拆成“计划 → 收集 → 提取 → 写作”。
// 每一步都是独立模型调用，避免一个大 prompt 同时选资料、读资料、提取和写答案。
import { z } from "zod";

import { getAllPolicies, getPolicyBySlug } from "./policies";
import type { Provider, ProviderName, TokenUsage } from "./providers";
import {
  hasSearchApiKey,
  readPage as fetchPage,
  resolveSearchConfig,
  searchWebResults,
  type AddressLookup,
  type FetchLike,
  type SearchProviderName,
  type SearchResult,
} from "./tools/web";

/** 研究链第一步生成的内部资料和搜索计划。 */
export interface ResearchPlan {
  policySlugs: string[];
  searches: string[];
}

/** 一个已收集的政策或网页来源。 */
export interface ResearchSource {
  id: number;
  kind: "policy" | "web";
  title: string;
  content: string;
  url?: string;
}

/** 研究链向终端或界面汇报进度的回调。 */
export interface ResearchEvents {
  /** 汇报当前研究步骤。 */
  step?: (message: string) => void;
  /** 输出研究过程中的文本。 */
  text?: (delta: string) => void;
  /** 记录研究链内部小模型调用费用。 */
  spend?: (model: string, usage: TokenUsage) => void;
}

/** 运行研究链时可注入的搜索、读网页和模型调用函数。 */
export interface ResearchOptions {
  smallModel?: string;
  largeModel?: string;
  braveApiKey?: string;
  serpApiKey?: string;
  searchProvider?: SearchProviderName;
  fetch?: FetchLike;
  lookup?: AddressLookup;
  // 测试注入：不打真实搜索 API/网页。
  search?: (query: string) => Promise<SearchResult[]>;
  /** 读取网页正文的函数。 */
  readPage?: (url: string) => Promise<string>;
}

/** 研究链最终答案、来源和花费。 */
export interface ResearchResult {
  answer: string;
  plan: ResearchPlan;
  sources: ResearchSource[];
  modelCalls: number;
}

const planSchema = z.object({
  policySlugs: z.array(z.string().trim().min(1)).max(3),
  searches: z.array(z.string().trim().min(1)).max(3),
});

/** 解析并校验后的研究计划。 */
type ParsedPlan =
  { ok: true; plan: ResearchPlan } | { ok: false; error: string };

/** 返回研究链默认的小模型和写作模型。 */
function defaultModels(providerName: ProviderName): {
  smallModel: string;
  largeModel: string;
} {
  if (providerName === "openai") {
    return { smallModel: "gpt-5.4-mini", largeModel: "gpt-5.4" };
  }
  return { smallModel: "deepseek-flash", largeModel: "deepseek-v4-pro" };
}

/** 用环境变量覆盖计划模型和写作模型。 */
function resolveModels(
  provider: Provider,
  options: ResearchOptions,
): { smallModel: string; largeModel: string } {
  const defaults = defaultModels(provider.name);
  return {
    smallModel:
      options.smallModel ??
      process.env.RESEARCH_SMALL_MODEL ??
      defaults.smallModel,
    largeModel:
      options.largeModel ??
      process.env.RESEARCH_LARGE_MODEL ??
      defaults.largeModel,
  };
}

/** 从模型输出中提取 JSON 对象，兼容额外说明文字。 */
function extractJsonObject(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1] ?? raw;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");

  if (start >= 0 && end > start) {
    return candidate.slice(start, end + 1);
  }
  return candidate.trim();
}

/** 校验研究计划；失败时把错误返回给模型修正。 */
function parsePlan(raw: string): ParsedPlan {
  let json: unknown;
  try {
    json = JSON.parse(extractJsonObject(raw));
  } catch (error) {
    return {
      ok: false,
      error: `Output is not valid JSON: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }

  const parsed = planSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, error: z.prettifyError(parsed.error) };
  }

  return {
    ok: true,
    plan: {
      policySlugs: [...new Set(parsed.data.policySlugs)].slice(0, 3),
      searches: [...new Set(parsed.data.searches)].slice(0, 3),
    },
  };
}

/** 研究链内部一次性模型调用的参数。 */
interface ModelCallOptions {
  model: string;
  system: string;
  user: string;
  maxTokens?: number;
  /** 输出研究过程中的文本。 */
  text?: (delta: string) => void;
}

/** 调用模型并取得完整文本结果。 */
async function complete(
  provider: Provider,
  call: ModelCallOptions,
  onSpend: (model: string, usage: TokenUsage) => void,
): Promise<string> {
  const result = await provider.stream(
    {
      model: call.model,
      system: call.system,
      messages: [{ role: "user", content: call.user }],
      maxTokens: call.maxTokens ?? 1200,
    },
    call.text ? { text: call.text } : {},
  );

  onSpend(call.model, {
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
  });

  return result.text.trim();
}

/** 生成“选择政策和搜索词”的计划提示词。 */
function buildPlanPrompt(question: string): { system: string; user: string } {
  const catalog = getAllPolicies()
    .map((policy) => `- ${policy.slug}: ${policy.title}`)
    .join("\n");

  const system = `You are a research planner for WorkBot. Choose the smallest set of sources needed to answer the question.
Return ONLY minified JSON matching this shape:
{"policySlugs": string[], "searches": string[]}
Rules:
- policySlugs must come from the provided policy catalog and contain at most 3 items.
- searches are public-web queries needed only when local policies may be insufficient; use at most 3 items.
- Use empty arrays when a source type is unnecessary. Do not output markdown or explanation.`;

  const user = `Question:
${question}

Available local policies:
${catalog}`;

  return { system, user };
}

/** 让小模型生成结构化研究计划。 */
async function createPlan(
  question: string,
  provider: Provider,
  model: string,
  onSpend: (model: string, usage: TokenUsage) => void,
): Promise<ResearchPlan> {
  const first = buildPlanPrompt(question);
  let raw = await complete(
    provider,
    { model, system: first.system, user: first.user, maxTokens: 500 },
    onSpend,
  );
  let parsed = parsePlan(raw);

  if (parsed.ok) return parsed.plan;

  const retryUser = `${first.user}

Your previous output was invalid:
${parsed.error}

Your previous raw output was:
${raw}

Return one corrected JSON object only. Do not include markdown.`;

  raw = await complete(
    provider,
    { model, system: first.system, user: retryUser, maxTokens: 500 },
    onSpend,
  );
  parsed = parsePlan(raw);

  if (parsed.ok) return parsed.plan;

  throw new Error(
    `Research planner returned invalid JSON after one correction retry. Last model output:\n${raw}`,
  );
}

/** 读取内部政策和网页；网页失败时降级使用搜索摘要。 */
async function collectSources(
  question: string,
  plan: ResearchPlan,
  events: ResearchEvents,
  options: ResearchOptions,
): Promise<ResearchSource[]> {
  const sources: ResearchSource[] = [];
  const seenUrls = new Set<string>();

  for (const slug of plan.policySlugs) {
    const policy = getPolicyBySlug(slug);
    if (!policy) continue;

    sources.push({
      id: sources.length + 1,
      kind: "policy",
      title: policy.title,
      content: policy.body,
    });
  }

  const searchConfig = resolveSearchConfig({
    braveApiKey: options.braveApiKey,
    serpApiKey: options.serpApiKey,
    searchProvider: options.searchProvider,
  });
  const searchQueries = plan.searches.slice(0, 3);

  if (searchQueries.length > 0 && !hasSearchApiKey(searchConfig)) {
    events.step?.("未配置搜索 key，仅使用内部政策");
    return sources.map((source, index) => ({ ...source, id: index + 1 }));
  }

  const search =
    options.search ??
    ((query: string) =>
      searchWebResults(query, {
        ...searchConfig,
        fetch: options.fetch,
        lookup: options.lookup,
      }));

  const readPage =
    options.readPage ??
    ((url: string) =>
      fetchPage(url, {
        fetch: options.fetch,
        lookup: options.lookup,
      }));

  for (const query of searchQueries) {
    try {
      const results = await search(query);
      const first = results.find(
        (result) => result.url && !seenUrls.has(result.url),
      );
      if (!first?.url) continue;

      seenUrls.add(first.url);
      let content: string;

      try {
        content = await readPage(first.url);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        content = `Web page could not be read (${reason}). Search snippet fallback:\n${first.description}`;
      }

      sources.push({
        id: sources.length + 1,
        kind: "web",
        title: first.title,
        url: first.url,
        content: `URL: ${first.url}\n\n${content}`,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      events.step?.(`网页搜索“${query}”失败，已跳过：${reason}`);
    }
  }

  return sources.map((source, index) => ({ ...source, id: index + 1 }));
}

/** 针对每个来源提取带编号的相关要点。 */
async function extractSourceNotes(
  question: string,
  sources: ResearchSource[],
  provider: Provider,
  model: string,
  onSpend: (model: string, usage: TokenUsage) => void,
): Promise<string[]> {
  return Promise.all(
    sources.map(async (source) => {
      const system = `You extract facts relevant to the user's question from one numbered source.
Also keep adjacent numeric limits, approval thresholds, refund windows, store-credit limits, and escalation exceptions that a support agent would need for the same workflow.
Output concise bullet points. Every bullet must preserve the source citation [${source.id}].
Do not add facts from outside this source. If the source has no relevant fact, output "- No relevant fact found [${source.id}]."`;

      const user = `Question:
${question}

Source [${source.id}] title: ${source.title}
Source content:
${source.content}`;

      try {
        const notes = await complete(
          provider,
          { model, system, user, maxTokens: 1200 },
          onSpend,
        );
        return `### Source [${source.id}] ${source.title}\n${notes}`;
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(
          `Failed to extract source [${source.id}] "${source.title}": ${reason}`,
        );
      }
    }),
  );
}

/** 让写作模型只依据提取要点生成带引用的答案。 */
async function writeAnswer(
  question: string,
  sources: ResearchSource[],
  notes: string[],
  provider: Provider,
  model: string,
  events: ResearchEvents,
  onSpend: (model: string, usage: TokenUsage) => void,
): Promise<string> {
  const sourceList =
    sources.length > 0
      ? sources.map((source) => `[${source.id}] ${source.title}`).join("\n")
      : "No sources were collected.";

  const system = `You are WorkBot's research writer. Answer using ONLY the extracted notes.
Rules:
- Put a citation like [1] after every factual sentence or bullet.
- Include adjacent approval limits from the notes when they belong to the same workflow, including store credit when present.
- Do not invent numbers, deadlines, approvals, or policy coverage.
- If the notes do not contain the answer, say plainly that the available policies do not cover it and tell the user which responsible team or lead to ask.
- End with a "Sources" list using the provided source numbers and titles.
- Keep the answer practical and concise.`;

  const user = `Question:
${question}

Extracted notes:
${notes.join("\n\n")}

Source list:
${sourceList}`;

  return complete(
    provider,
    { model, system, user, maxTokens: 2000, text: events.text },
    onSpend,
  );
}

/** 执行计划、收集、提取和写作四步研究链。 */
export async function research(
  question: string,
  provider: Provider,
  events: ResearchEvents = {},
  options: ResearchOptions = {},
): Promise<ResearchResult> {
  const trimmedQuestion = question.trim();
  if (!trimmedQuestion) {
    throw new Error("Research question must not be empty.");
  }

  const models = resolveModels(provider, options);
  let modelCalls = 0;
  /** 把内部模型调用费用汇报给 Session。 */
  const onSpend = (model: string, usage: TokenUsage) => {
    modelCalls += 1;
    events.spend?.(model, usage);
  };

  events.step?.("正在选择资料源");
  const plan = await createPlan(
    trimmedQuestion,
    provider,
    models.smallModel,
    onSpend,
  );

  const searchConfig = resolveSearchConfig({
    braveApiKey: options.braveApiKey,
    serpApiKey: options.serpApiKey,
    searchProvider: options.searchProvider,
  });
  const plannedSourceCount =
    plan.policySlugs.length +
    (hasSearchApiKey(searchConfig) ? plan.searches.length : 0);
  events.step?.(`正在读取 ${Math.max(plannedSourceCount, 0)} 份资料`);

  const sources = await collectSources(trimmedQuestion, plan, events, options);

  events.step?.("正在提取要点");
  const notes = await extractSourceNotes(
    trimmedQuestion,
    sources,
    provider,
    models.largeModel,
    onSpend,
  );

  events.step?.("正在写答案");
  const answer = await writeAnswer(
    trimmedQuestion,
    sources,
    notes,
    provider,
    models.largeModel,
    events,
    onSpend,
  );

  return { answer, plan, sources, modelCalls };
}
