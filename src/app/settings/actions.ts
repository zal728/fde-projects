"use server";

import { refresh } from "next/cache";

import { forget, forgetAll } from "@/lib/memory";
import { visitorId } from "@/lib/visitor";

export async function forgetMemory(id: string): Promise<void> {
  const visitor = await visitorId();
  if (!visitor) return;

  await forget(visitor, id);
  refresh();
}

export async function forgetAllMemories(): Promise<void> {
  const visitor = await visitorId();
  if (!visitor) return;

  await forgetAll(visitor);
  refresh();
}
