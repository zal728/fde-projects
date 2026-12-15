import { io } from "next/cache";
import { z } from "zod";

import { query } from "./db";
import {
  requestInputSchema,
  requestSchema,
  requestStatusSchema,
  type CreateRequestResult,
  type Request,
  type RequestStatus,
  type UpdateStatusResult,
} from "./request-model";

// 原有 import 路径保持不变：页面与路由继续从 "@/lib/requests" 取类型和常量。
export * from "./request-model";

type RequestRow = Omit<Request, "createdAt"> & {
  createdAt: string | Date;
};

const selectColumns = `id, title, details, team, priority, status, created_at as "createdAt"`;

function toRequest(row: RequestRow): Request {
  return requestSchema.parse({
    ...row,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : row.createdAt,
  });
}

/** 校验失败返回字段错误且不入库；成功插入数据库，status 默认 open。 */
export async function createRequest(
  input: unknown,
): Promise<CreateRequestResult> {
  const parsed = requestInputSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: z.flattenError(parsed.error).fieldErrors };
  }
  await io();
  const rows = await query<RequestRow>(
    `insert into requests (title, details, team, priority, status)
     values ($1, $2, $3, $4, 'open')
     returning ${selectColumns}`,
    [
      parsed.data.title,
      parsed.data.details,
      parsed.data.team,
      parsed.data.priority,
    ],
  );
  return { success: true, request: toRequest(rows[0]) };
}

/** newest 在前。team / status 过滤下推到 SQL where。io() 标记请求期读取。 */
export async function listRequests(filters?: {
  team?: Request["team"];
  status?: RequestStatus;
}): Promise<Request[]> {
  await io();
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (filters?.team !== undefined) {
    params.push(filters.team);
    conditions.push(`team = $${params.length}`);
  }
  if (filters?.status !== undefined) {
    params.push(filters.status);
    conditions.push(`status = $${params.length}`);
  }
  const where =
    conditions.length > 0 ? `where ${conditions.join(" and ")}` : "";
  const rows = await query<RequestRow>(
    // created_at 精度可能只到毫秒；同一毫秒内的插入用物理行顺序兜底。
    `select ${selectColumns} from requests ${where} order by created_at desc, ctid desc`,
    params,
  );
  return rows.map(toRequest);
}

/** 按 id 取单条；非法 UUID 或找不到都返回 null。io() 标记请求期读取。 */
export async function getRequestById(id: string): Promise<Request | null> {
  if (!z.uuid().safeParse(id).success) {
    return null;
  }
  await io();
  const rows = await query<RequestRow>(
    `select ${selectColumns} from requests where id = $1`,
    [id],
  );
  return rows.length > 0 ? toRequest(rows[0]) : null;
}

/**
 * 改状态：先过 requestStatusSchema，非法状态值直接拒绝；
 * 再校验 id，非法 UUID 或找不到都返回 not_found。
 */
export async function updateRequestStatus(
  id: string,
  status: unknown,
): Promise<UpdateStatusResult> {
  const parsed = requestStatusSchema.safeParse(status);
  if (!parsed.success) {
    return { success: false, error: "invalid_status" };
  }
  if (!z.uuid().safeParse(id).success) {
    return { success: false, error: "not_found" };
  }
  await io();
  const rows = await query<RequestRow>(
    `update requests set status = $1 where id = $2 returning ${selectColumns}`,
    [parsed.data, id],
  );
  if (rows.length === 0) {
    return { success: false, error: "not_found" };
  }
  return { success: true, request: toRequest(rows[0]) };
}
