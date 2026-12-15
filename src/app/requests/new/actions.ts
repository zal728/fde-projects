"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { track } from "@/lib/analytics";
import {
  createRequest,
  requestInputSchema,
  type FieldErrors,
} from "@/lib/requests";

export type RequestFormState = { errors: FieldErrors };

/**
 * 表单 Server Action：与 API、类型推导共用 WB-5 的同一个 schema。
 * 校验失败返回字段错误供 useActionState 展示；成功 redirect 到列表。
 * redirect 通过抛异常实现，必须是函数里最后一条语句。
 */
export async function submitRequest(
  _prevState: RequestFormState,
  formData: FormData,
): Promise<RequestFormState> {
  const parsed = requestInputSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors };
  }
  const created = await createRequest(parsed.data);
  if (!created.success) {
    return { errors: created.errors };
  }
  await track("request_submitted", {
    requestId: created.request.id,
    team: created.request.team,
    priority: created.request.priority,
  });
  redirect("/requests");
}
