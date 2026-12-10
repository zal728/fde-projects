import { z } from "zod";

import { createRequest, listRequests } from "@/lib/requests";

import { RequestsCreateRequestSchema } from "./types";

/** GET /api/requests：newest 在前；经 listRequests（带 io()）读取。 */
export async function GET(): Promise<Response> {
  const requests = await listRequests();
  return Response.json({ requests });
}

/** POST /api/requests：校验失败 400 带字段错误，成功 201。 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "invalid input", issues: { body: ["Expected a JSON object."] } },
      { status: 400 },
    );
  }

  const parsed = RequestsCreateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: "invalid input",
        issues: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400 },
    );
  }

  const created = await createRequest(parsed.data);
  if (!created.success) {
    return Response.json(
      { error: "invalid input", issues: created.errors },
      { status: 400 },
    );
  }
  return Response.json({ request: created.request }, { status: 201 });
}
