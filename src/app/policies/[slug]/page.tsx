import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";

import {
  getAllPolicies,
  getPolicyBySlug,
  type PolicyOwner,
} from "@/lib/policies";

const ownerLabels: Record<PolicyOwner, string> = {
  operations: "Operations",
  finance: "Finance",
  support: "Support",
  it: "IT",
};

export function generateStaticParams() {
  return getAllPolicies().map((policy) => ({ slug: policy.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const policy = getPolicyBySlug(slug);
  return { title: policy?.title ?? "Policy" };
}

export default async function PolicyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const policy = getPolicyBySlug(slug);
  if (policy === null) {
    notFound();
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-16">
      <Link
        href="/policies"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← Policies
      </Link>
      <p className="mt-8 text-sm text-muted-foreground">
        {ownerLabels[policy.owner]} · updated {policy.updated}
      </p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">
        {policy.title}
      </h1>
      <article className="prose prose-neutral mt-8 max-w-none dark:prose-invert">
        <ReactMarkdown>{policy.body}</ReactMarkdown>
      </article>
    </main>
  );
}
