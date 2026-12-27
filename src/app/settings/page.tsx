import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import {
  listMemories,
  memoryKinds,
  type Memory,
  type MemoryKind,
} from "@/lib/memory";
import { visitorId } from "@/lib/visitor";

import { forgetAllMemories, forgetMemory } from "./actions";

export const metadata: Metadata = {
  title: "Settings",
};

const groupLabels: Record<MemoryKind, string> = {
  preference: "Preferences",
  entity: "People, teams and systems",
  case: "Cases",
};

/** 按偏好、实体和案例展示记忆及删除按钮。 */
export async function MemorySettings() {
  const visitor = await visitorId();

  if (!visitor) {
    return (
      <p className="text-sm text-muted-foreground">
        We could not identify this browser yet. Refresh the page once and try
        again.
      </p>
    );
  }

  let memories: Memory[] = [];
  try {
    memories = await listMemories(visitor);
  } catch {
    memories = [];
  }

  if (memories.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No memories yet. Tell WorkBot about your role, team, preferences, or an
        ongoing case, and it will remember the useful details here.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      {memoryKinds.map((kind) => {
        const items = memories.filter((memory) => memory.kind === kind);
        if (items.length === 0) return null;

        return (
          <section key={kind} className="space-y-3">
            <h2 className="text-sm font-medium text-muted-foreground">
              {groupLabels[kind]}
            </h2>
            <div className="divide-y rounded-lg border">
              {items.map((memory) => (
                <div
                  key={memory.id}
                  className="flex items-center justify-between gap-4 px-4 py-3"
                >
                  <p className="text-sm">{memory.text}</p>
                  <form action={forgetMemory.bind(null, memory.id)}>
                    <Button type="submit" variant="ghost" size="sm">
                      Forget
                    </Button>
                  </form>
                </div>
              ))}
            </div>
          </section>
        );
      })}

      <form action={forgetAllMemories}>
        <Button type="submit" variant="outline" size="sm">
          Forget everything
        </Button>
      </form>
    </div>
  );
}

/** 记忆设置页；无访客 cookie 时提示刷新。 */
export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="mb-3 text-3xl font-semibold tracking-tight">Settings</h1>
      <p className="mb-8 max-w-2xl text-sm leading-6 text-muted-foreground">
        What WorkBot has learned about you from your conversations. It uses this
        to answer better, and forgets anything you ask it to.
      </p>

      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading memories…</p>
        }
      >
        <MemorySettings />
      </Suspense>

      <p className="mt-10 text-xs text-muted-foreground">
        Looking for deployment information?{" "}
        <Link href="/admin/settings" className="underline underline-offset-4">
          Open admin settings
        </Link>
        .
      </p>
    </main>
  );
}
