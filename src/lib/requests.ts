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

/** 数据库中的请求记录。 */
type RequestRow = Omit<Request, "createdAt"> & {
  createdAt: string | Date;
};

/** 简单 count 查询结果。 */
type CountRow = {
  count: number | string;
};

/** 按状态统计的一行结果。 */
type StatusSummaryRow = CountRow & {
  total: number | string;
  open: number | string;
  in_progress: number | string;
  done: number | string;
};

const selectColumns = `id, title, details, team, priority, status, created_at as "createdAt"`;

/** 生成运营看板需要的总数、分布和最新请求。 */
export type RequestSummary = {
  total: number;
  byStatus: Record<RequestStatus, number>;
  byTeam: Record<Request["team"], number>;
  byPriority: Record<Request["priority"], number>;
  latest: Request[];
};

/** 把数据库 count 字段转成数字。 */
function toCount(value: number | string | undefined): number {
  return Number(value ?? 0);
}

/** 初始化团队分布计数。 */
function emptyTeamCounts(): Record<Request["team"], number> {
  return { operations: 0, finance: 0, support: 0 };
}

/** 初始化优先级分布计数。 */
function emptyPriorityCounts(): Record<Request["priority"], number> {
  return { low: 0, normal: 0, high: 0 };
}

/** 把数据库行转换成业务请求对象。 */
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

/**
 * Day 9 生成式看板使用的汇总数据。
 * 状态统计覆盖全部请求；团队和优先级分布只看仍在 open 的请求。
 */
export async function requestSummary(): Promise<RequestSummary> {
  await io();

  const [statusRows, teamRows, priorityRows, latestRows] = await Promise.all([
    query<StatusSummaryRow>(`
      select
        count(*) as total,
        count(*) filter (where status = 'open') as open,
        count(*) filter (where status = 'in_progress') as in_progress,
        count(*) filter (where status = 'done') as done
      from requests
    `),
    query<{ team: Request["team"] } & CountRow>(`
      select team, count(*)::int as count
      from requests
      where status = 'open'
      group by team
    `),
    query<{ priority: Request["priority"] } & CountRow>(`
      select priority, count(*)::int as count
      from requests
      where status = 'open'
      group by priority
    `),
    query<RequestRow>(
      `select ${selectColumns}
       from requests
       order by created_at desc, ctid desc
       limit 10`,
    ),
  ]);

  const status = statusRows[0];
  const byTeam = emptyTeamCounts();
  const byPriority = emptyPriorityCounts();

  for (const row of teamRows) {
    if (row.team in byTeam) byTeam[row.team] = toCount(row.count);
  }
  for (const row of priorityRows) {
    if (row.priority in byPriority) {
      byPriority[row.priority] = toCount(row.count);
    }
  }

  return {
    total: toCount(status?.total),
    byStatus: {
      open: toCount(status?.open),
      in_progress: toCount(status?.in_progress),
      done: toCount(status?.done),
    },
    byTeam,
    byPriority,
    latest: latestRows.map(toRequest),
  };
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
