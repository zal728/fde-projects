"use server";

import { refresh } from "next/cache";

import { forget, forgetAll } from "@/lib/memory";
import { visitorId } from "@/lib/visitor";

/** 删除当前访客的一条记忆，并校验记忆归属。 */
export async function forgetMemory(id: string): Promise<void> {
  const visitor = await visitorId();
  if (!visitor) return;

  await forget(visitor, id);
  refresh();
}

/** 清空当前访客的全部记忆。 */
export async function forgetAllMemories(): Promise<void> {
  const visitor = await visitorId();
  if (!visitor) return;

  await forgetAll(visitor);
  refresh();
}
