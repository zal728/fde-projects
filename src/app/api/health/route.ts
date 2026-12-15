import { connection } from "next/server";

import { config } from "@/lib/config";
import { query } from "@/lib/db";

import { healthErrorResponseSchema, healthResponseSchema } from "./types";

export async function GET() {
  await connection();
  try {
    await query("select 1");
  } catch {
    const body = healthErrorResponseSchema.parse({
      status: "error",
      database: "unreachable",
      error: "database unreachable",
      commit: config.commit,
    });
    return Response.json(body, { status: 503 });
  }
  const body = healthResponseSchema.parse({
    status: "ok",
    database: "ok",
    commit: config.commit,
  });
  return Response.json(body);
}
