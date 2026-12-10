import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { RequestsTable } from "@/components/requests-table";
import { Button } from "@/components/ui/button";
import { listRequests } from "@/lib/requests";

export const metadata: Metadata = {
  title: "Requests",
};

export default function RequestsPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-16">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Requests</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Everything submitted by the team, newest first.
          </p>
        </div>
        <Button render={<Link href="/requests/new" />}>New request</Button>
      </div>
      <Suspense
        fallback={
          <p className="mt-8 text-sm text-muted-foreground">
            Loading requests…
          </p>
        }
      >
        <RequestsList />
      </Suspense>
    </main>
  );
}

async function RequestsList() {
  const requests = await listRequests();
  return <RequestsTable requests={requests} />;
}
