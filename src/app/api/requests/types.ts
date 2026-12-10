import { z } from "zod";

import { requestInputSchema, requestSchema } from "@/lib/requests";

/**
 * 请求体 schema 直接复用 WB-5 的同一个（表单 / API / 类型推导三处共用），
 * 这里只做别名导出，不另抄一份。
 */
export const RequestsCreateRequestSchema = requestInputSchema;
export type RequestsCreateRequest = z.infer<typeof RequestsCreateRequestSchema>;

export const requestResponseSchema = z.object({ request: requestSchema });
export type RequestResponse = z.infer<typeof requestResponseSchema>;

export const requestsListResponseSchema = z.object({
  requests: z.array(requestSchema),
});
export type RequestsListResponse = z.infer<typeof requestsListResponseSchema>;

export const requestsErrorResponseSchema = z.object({
  error: z.string(),
  issues: z.record(z.string(), z.array(z.string()).optional()),
});
export type RequestsErrorResponse = z.infer<typeof requestsErrorResponseSchema>;
