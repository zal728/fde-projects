import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { RequestsTable } from "@/components/requests-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { countRequestsByStatus, listRequests } from "@/lib/requests";

export const metadata: Metadata = {
  title: "Admin overview",
};

const statusCards = ["open", "in_progress", "done"] as const;

export default function AdminPage() {
  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Overview</h1>
        <Button variant="outline" render={<Link href="/requests" />}>
          All requests
        </Button>
      </div>
      <Suspense
        fallback={
          <p className="mt-8 text-sm text-muted-foreground">
            Loading overview…
          </p>
        }
      >
        <Overview />
      </Suspense>
    </div>
  );
}

async function Overview() {
  const requests = await listRequests();
  const counts = countRequestsByStatus(requests);

  return (
    <>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {statusCards.map((status) => (
          <Card key={status}>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {status}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold">{counts[status]}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <h2 className="mt-10 text-lg font-semibold tracking-tight">
        Latest requests
      </h2>
      <RequestsTable requests={requests.slice(0, 5)} />
    </>
  );
}
