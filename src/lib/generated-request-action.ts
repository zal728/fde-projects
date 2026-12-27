import { z } from "zod";

import { generatedFormDefaults } from "./catalog";
import { requestInputSchema } from "./request-model";

/** 生成表单的提交中、成功、错误和字段错误状态。 */
export type GeneratedSubmissionState = {
  status: "idle" | "submitting" | "success" | "error";
  message: string;
  ok: boolean | null;
  fieldErrors?: Record<string, string[]>;
};

/** 任意 JSON 对象。 */
type JsonRecord = Record<string, unknown>;

/** 把未知表单值安全转成对象。 */
function asRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : {};
}

/** 从校验错误中取出第一个字段错误。 */
function firstFieldError(
  fieldErrors: Record<string, string[] | undefined>,
  friendlyRequiredMessages = false,
): string {
  if (friendlyRequiredMessages) {
    if (fieldErrors.title?.length) return "Title is required.";
    if (fieldErrors.team?.length) return "Choose a valid team.";
    if (fieldErrors.priority?.length) return "Choose a valid priority.";
  }
  const first = Object.values(fieldErrors).find((messages) => messages?.length);
  return first?.[0] ?? "Please check the form fields and try again.";
}

/**
 * 生成式表单的唯一提交逻辑。
 * state 来自 json-render store，setPath 用来写 /submission 和 /form。
 * 单独抽出来是为了在没有 React/DOM 的情况下做单元测试。
 */
export async function submitGeneratedRequest(
  state: unknown,
  setPath: (path: string, value: unknown) => void,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const root = asRecord(state);
  const form = asRecord(root.form);

  setPath("/submission", {
    status: "submitting",
    message: "Submitting request…",
    ok: null,
  } satisfies GeneratedSubmissionState);

  const parsed = requestInputSchema.safeParse(form);
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    setPath("/submission", {
      status: "error",
      message: firstFieldError(fieldErrors, true),
      ok: false,
      fieldErrors,
    } satisfies GeneratedSubmissionState);
    return;
  }

  try {
    const response = await fetchImpl("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    });

    if (!response.ok) {
      let message = "The request could not be saved. Please try again.";
      let fieldErrors: Record<string, string[]> | undefined;

      try {
        const body = (await response.json()) as {
          error?: string;
          issues?: { fieldErrors?: Record<string, string[]> };
        };
        fieldErrors = body.issues?.fieldErrors;
        if (fieldErrors) message = firstFieldError(fieldErrors);
        else if (body.error) message = body.error;
      } catch {
        // 非 JSON 错误响应时保留通用提示。
      }

      setPath("/submission", {
        status: "error",
        message,
        ok: false,
        ...(fieldErrors ? { fieldErrors } : {}),
      } satisfies GeneratedSubmissionState);
      return;
    }

    setPath("/form", { ...generatedFormDefaults });
    setPath("/submission", {
      status: "success",
      message: "Request created and added to /requests.",
      ok: true,
    } satisfies GeneratedSubmissionState);
  } catch {
    setPath("/submission", {
      status: "error",
      message: "Network error. Your entries were kept. Please try again.",
      ok: false,
    } satisfies GeneratedSubmissionState);
  }
}
