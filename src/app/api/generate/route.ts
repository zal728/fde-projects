import { buildUserPrompt, isNonEmptySpec, type Spec } from "@json-render/core";
import { createTextStreamResponse, streamText, toTextStream } from "ai";
import { z } from "zod";

import { chatModel } from "@/lib/chat";
import { catalogPromptRules, workbotCatalog } from "@/lib/catalog";
import { requestSummary } from "@/lib/requests";

const generateRequestBodySchema = z.object({
  prompt: z.string().trim().min(1, "prompt is required").max(2000),
  currentSpec: z.unknown().nullable().optional(),
  context: z
    .object({
      previousSpec: z.unknown().nullable().optional(),
    })
    .passthrough()
    .optional(),
});

/** 从请求体或上一版上下文中取出当前页面 Spec。 */
function extractCurrentSpec(body: {
  currentSpec?: unknown;
  context?: { previousSpec?: unknown };
}): Spec | null {
  const candidates = [body.currentSpec, body.context?.previousSpec];
  for (const candidate of candidates) {
    if (isNonEmptySpec(candidate)) return candidate;
  }
  return null;
}

/** 生成式 UI 接口：注入组件目录和真实请求统计，流式返回页面 JSON Patch。 */
export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const parsedBody = generateRequestBodySchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return Response.json(
      {
        error: "Invalid generate request.",
        issues: z.flattenError(parsedBody.error).fieldErrors,
      },
      { status: 400 },
    );
  }

  const currentSpec = extractCurrentSpec(parsedBody.data);
  const summary = await requestSummary();

  const systemPrompt = [
    workbotCatalog.prompt({ customRules: catalogPromptRules }),
    "",
    "LIVE REQUEST SUMMARY — use these numbers exactly and never invent figures:",
    JSON.stringify(summary),
    "",
    "The latest array contains the newest requests first. Dates and titles must come from this JSON when they are shown.",
  ].join("\n");

  const userPrompt = buildUserPrompt({
    prompt: parsedBody.data.prompt,
    currentSpec,
    editModes: ["patch"],
  });

  const result = streamText({
    model: chatModel(),
    system: systemPrompt,
    prompt: userPrompt,
    maxOutputTokens: 8192,
  });

  return createTextStreamResponse({
    stream: toTextStream({ stream: result.stream }),
  });
}
