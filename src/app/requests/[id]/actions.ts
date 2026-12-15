"use server";

import { refresh } from "next/cache";

import { track } from "@/lib/analytics";
import { updateRequestStatus, type RequestStatus } from "@/lib/requests";

/**
 * 详情页的状态按钮：每个按钮 formAction={setStatus.bind(null, id, status)}。
 * 改完调 refresh()，让当前路由重新跑一遍，页面立刻显示新状态。
 */
export async function setStatus(
  id: string,
  status: RequestStatus,
): Promise<void> {
  const result = await updateRequestStatus(id, status);
  if (result.success) {
    await track("request_status_changed", {
      requestId: result.request.id,
      team: result.request.team,
      status: result.request.status,
    });
  }
  refresh();
}
