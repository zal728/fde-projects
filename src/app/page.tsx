import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const areas = [
  {
    title: "Operations",
    body: "Answers policy questions and files requests from any channel.",
  },
  {
    title: "Finance",
    body: "Explains invoices and expense rules, and tracks what needs approval.",
  },
  {
    title: "Support",
    body: "Drafts replies from the knowledge base, with sources, for a person to send.",
  },
];

/** 渲染「首页」界面。 */
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 pb-24">
      <section className="py-20">
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          An assistant for the teams that keep a company running
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-pretty text-muted-foreground">
          WorkBot answers questions, files requests and runs workflows for
          operations, finance and support teams, and for the customers they
          serve.
        </p>

        <div className="mt-10 flex flex-wrap items-center gap-3">
          <Button size="lg" render={<Link href="/chat" />}>
            Open chat
            <ArrowRight />
          </Button>
          <Button
            size="lg"
            variant="outline"
            render={<Link href="/admin/settings" />}
          >
            Open settings
          </Button>
          <Button
            size="lg"
            variant="outline"
            render={<Link href="/api/health" />}
          >
            Health check
          </Button>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {areas.map((area) => (
          <Card key={area.title}>
            <CardHeader>
              <CardTitle>{area.title}</CardTitle>
              <CardDescription>{area.body}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </section>
    </main>
  );
}
