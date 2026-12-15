"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: unknown;
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-start justify-center gap-5 px-6 py-24">
      <p className="font-mono text-sm text-muted-foreground">Error</p>
      <h1 className="text-3xl font-semibold tracking-tight">
        Something went wrong
      </h1>
      <p className="max-w-md text-muted-foreground">
        We could not load this page. Try again in a moment.
      </p>
      <Button onClick={() => reset()}>Try again</Button>
    </main>
  );
}
