import { createRequest, listRequests } from "../src/lib/requests";

const demoRequests = [
  {
    title: "Provision laptop for new hire",
    details: "Set up a laptop and accounts for Monday's onboarding.",
    team: "operations",
    priority: "high",
  },
  {
    title: "Restock office supplies",
    details: "Printer paper, pens and coffee are running low.",
    team: "operations",
    priority: "low",
  },
  {
    title: "Approve Q1 vendor invoices",
    details: "Review the pending invoice batch from the finance inbox.",
    team: "finance",
    priority: "high",
  },
  {
    title: "Update travel expense policy",
    details: "Refresh the per-diem guidance for the new quarter.",
    team: "finance",
    priority: "normal",
  },
  {
    title: "Escalate login issue for Acme",
    details: "Customer reports repeated sign-in failures since this morning.",
    team: "support",
    priority: "high",
  },
  {
    title: "Share weekly support report",
    details: "Summarize ticket volume and response times for the team.",
    team: "support",
    priority: "low",
  },
] as const;

async function main(): Promise<void> {
  const existing = await listRequests();
  const existingTitles = new Set(existing.map((request) => request.title));
  let created = 0;

  for (const request of demoRequests) {
    if (existingTitles.has(request.title)) continue;
    const result = await createRequest(request);
    if (!result.success) {
      throw new Error(
        `Could not seed "${request.title}": ${JSON.stringify(result.errors)}`,
      );
    }
    created += 1;
  }

  console.info(
    `Seed complete: ${created} created, ${demoRequests.length - created} already present.`,
  );
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
