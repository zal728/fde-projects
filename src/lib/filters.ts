import { z } from "zod";

import { requestStatusSchema } from "./requests";

export const requestTeams = ["operations", "finance", "support"] as const;
export type RequestTeam = (typeof requestTeams)[number];

/**
 * URL 上能带的筛选条件。每个字段都 .optional().catch(undefined)：
 * 出现未知值（?team=legal）或重复参数时当作没传，显示全量列表而不是报错。
 */
export const requestFiltersSchema = z.object({
  team: z.enum(requestTeams).optional().catch(undefined),
  status: requestStatusSchema.optional().catch(undefined),
});

export type RequestFilters = z.infer<typeof requestFiltersSchema>;

/** 拼一个保留其余维度的查询串；空值不出现，全员时得到 /requests。 */
export function buildRequestsHref(filters: RequestFilters): string {
  const params = new URLSearchParams();
  if (filters.team) params.set("team", filters.team);
  if (filters.status) params.set("status", filters.status);
  const query = params.toString();
  return query ? `/requests?${query}` : "/requests";
}
