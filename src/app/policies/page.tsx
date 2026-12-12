import type { Metadata } from "next";
import Link from "next/link";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getAllPolicies, type PolicyOwner } from "@/lib/policies";

export const metadata: Metadata = {
  title: "Policies",
};

const ownerLabels: Record<PolicyOwner, string> = {
  operations: "Operations",
  finance: "Finance",
  support: "Support",
  it: "IT",
};

export default function PoliciesPage() {
  const policies = getAllPolicies();

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Policies</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The rules the company runs on, each owned by a team.
      </p>
      <div className="mt-10">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Policy</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {policies.map((policy) => (
              <TableRow key={policy.slug}>
                <TableCell className="font-medium">
                  <Link
                    href={`/policies/${policy.slug}`}
                    className="hover:underline"
                  >
                    {policy.title}
                  </Link>
                </TableCell>
                <TableCell>{ownerLabels[policy.owner]}</TableCell>
                <TableCell className="text-muted-foreground">
                  {policy.updated}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </main>
  );
}
