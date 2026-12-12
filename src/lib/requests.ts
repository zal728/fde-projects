import { io } from "next/cache";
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

/**
 * 内存列表挂在 globalThis 上：Next 每个路由单独打包，模块级数组会变成
 * 一路由一份；globalThis 才是同进程内所有路由共享的那一份。
 */
const globalForRequests = globalThis as unknown as {
  workbotRequests?: Request[];
};

function store(): Request[] {
  return (globalForRequests.workbotRequests ??= []);
}

/** 校验失败返回字段错误且不入库；成功生成 id / createdAt，status 默认 open。 */
export async function createRequest(
  input: unknown,
): Promise<CreateRequestResult> {
  const parsed = requestInputSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: z.flattenError(parsed.error).fieldErrors };
  }
  await io();
  const request: Request = {
    ...parsed.data,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    status: "open",
  };
  store().push(request);
  return { success: true, request };
}

/** newest 在前。io() 标记请求期读取，避免列表被构建期冻结。可选按 team / status 过滤。 */
export async function listRequests(filters?: {
  team?: Request["team"];
  status?: RequestStatus;
}): Promise<Request[]> {
  await io();
  const all = [...store()].reverse();
  if (!filters) return all;
  return all.filter(
    (request) =>
      (filters.team === undefined || request.team === filters.team) &&
      (filters.status === undefined || request.status === filters.status),
  );
}

/** 按 id 取单条；找不到返回 null。io() 标记请求期读取。 */
export async function getRequestById(id: string): Promise<Request | null> {
  await io();
  return store().find((request) => request.id === id) ?? null;
}

/** 详情页要显示哪些按钮：除当前状态以外的所有状态。 */
export function statusTransitions(current: RequestStatus): RequestStatus[] {
  return requestStatusSchema.options.filter((status) => status !== current);
}

export type UpdateStatusResult =
  | { success: true; request: Request }
  | { success: false; error: "invalid_status" | "not_found" };

/**
 * 改状态：先过 requestStatusSchema，非法状态值直接拒绝；
 * 再找那条请求，找不到返回 not_found。原位替换，保持列表顺序不变。
 */
export async function updateRequestStatus(
  id: string,
  status: unknown,
): Promise<UpdateStatusResult> {
  const parsed = requestStatusSchema.safeParse(status);
  if (!parsed.success) {
    return { success: false, error: "invalid_status" };
  }
  await io();
  const list = store();
  const index = list.findIndex((request) => request.id === id);
  if (index === -1) {
    return { success: false, error: "not_found" };
  }
  const updated: Request = { ...list[index], status: parsed.data };
  list[index] = updated;
  return { success: true, request: updated };
}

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
