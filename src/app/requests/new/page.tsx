import type { Metadata } from "next";

import { RequestForm } from "@/components/request-form";

export const metadata: Metadata = {
  title: "New request",
};

export default function NewRequestPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">New request</h1>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">
        Describe what you need and which team should pick it up.
      </p>
      <RequestForm />
    </main>
  );
}
