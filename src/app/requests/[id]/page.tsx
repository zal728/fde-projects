import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";
import { track } from "@/lib/analytics";
import { getRequestById, type Request } from "@/lib/requests";

import { StatusActions } from "./status-actions";

export const metadata: Metadata = {
  title: "Request",
};

const statusVariant = {
  open: "secondary",
  in_progress: "default",
  done: "outline",
} as const;

const priorityVariant = {
  low: "outline",
  normal: "secondary",
  high: "destructive",
} as const;

function formatCreatedAt(iso: string): string {
  return `${iso.slice(0, 16).replace("T", " ")} UTC`;
}

export default function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-16">
      <Link
        href="/requests"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← Requests
      </Link>
      <Suspense
        fallback={
          <p className="mt-10 text-sm text-muted-foreground">
            Loading request…
          </p>
        }
      >
        <RequestDetail params={params} />
      </Suspense>
    </main>
  );
}

async function RequestDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const request = await getRequestById(id);
  if (request === null) {
    notFound();
  }
  await track("request_viewed", {
    requestId: request.id,
    team: request.team,
    status: request.status,
  });
  return <RequestBody request={request} />;
}

function RequestBody({ request }: { request: Request }) {
  return (
    <article className="mt-10">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="outline">{request.team}</Badge>
        <Badge variant={priorityVariant[request.priority]}>
          {request.priority}
        </Badge>
        <Badge variant={statusVariant[request.status]}>{request.status}</Badge>
      </div>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">
        {request.title}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Filed {formatCreatedAt(request.createdAt)}
      </p>
      {request.details ? (
        <p className="mt-8 leading-relaxed whitespace-pre-wrap">
          {request.details}
        </p>
      ) : (
        <p className="mt-8 text-sm text-muted-foreground">
          No details were added.
        </p>
      )}
      <StatusActions request={request} />
    </article>
  );
}
