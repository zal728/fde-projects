import { z } from "zod";

/**
 * 请求的输入 schema：表单、API 与类型推导共用这一份，不许另抄。
 * title 必填且 trim 后 1–120 字符；details 可空默认 ""；
 * team / priority 为枚举，priority 默认 normal。
 */
export const requestInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  details: z.string().trim().default(""),
  team: z.enum(["operations", "finance", "support"]),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
});

export type RequestInput = z.infer<typeof requestInputSchema>;

export const requestStatusSchema = z.enum(["open", "in_progress", "done"]);
export type RequestStatus = z.infer<typeof requestStatusSchema>;

/** 入库后的完整请求：输入字段 + id / createdAt / status。 */
export const requestSchema = requestInputSchema.extend({
  id: z.string(),
  createdAt: z.string(),
  status: requestStatusSchema,
});

export type Request = z.infer<typeof requestSchema>;

export type FieldErrors = { [key: string]: string[] | undefined };

export type CreateRequestResult =
  { success: true; request: Request } | { success: false; errors: FieldErrors };

/** 详情页要显示哪些按钮：除当前状态以外的所有状态。 */
export function statusTransitions(current: RequestStatus): RequestStatus[] {
  return requestStatusSchema.options.filter((status) => status !== current);
}

export type UpdateStatusResult =
  | { success: true; request: Request }
  | { success: false; error: "invalid_status" | "not_found" };

/** 按 status 计数（后台总览的三张卡片用）。 */
export function countRequestsByStatus(
  requests: Request[],
): Record<RequestStatus, number> {
  const counts: Record<RequestStatus, number> = {
    open: 0,
    in_progress: 0,
    done: 0,
  };
  for (const request of requests) {
    counts[request.status] += 1;
  }
  return counts;
}
