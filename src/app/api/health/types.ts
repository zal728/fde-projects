import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  database: z.literal("ok"),
  commit: z.string(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const healthErrorResponseSchema = z.object({
  status: z.literal("error"),
  database: z.literal("unreachable"),
  error: z.string(),
  commit: z.string(),
});
export type HealthErrorResponse = z.infer<typeof healthErrorResponseSchema>;
