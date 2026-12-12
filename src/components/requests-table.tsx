import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Request } from "@/lib/requests";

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

/**
 * 请求表格（列表页与后台总览共用）。
 * 传入顺序即展示顺序（调用方保证 newest 在前）；空态给文案与去表单的按钮。
 */
export function RequestsTable({ requests }: { requests: Request[] }) {
  if (requests.length === 0) {
    return (
      <div className="mt-8 flex flex-col items-center gap-4 rounded-lg border border-dashed border-border px-6 py-16 text-center">
        <p className="text-sm text-muted-foreground">
          No requests yet. Submit the first one and it will show up here.
        </p>
        <Button render={<Link href="/requests/new" />}>New request</Button>
      </div>
    );
  }

  return (
    <div className="mt-8">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Title</TableHead>
            <TableHead>Team</TableHead>
            <TableHead>Priority</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {requests.map((request) => (
            <TableRow key={request.id}>
              <TableCell className="font-medium">
                <Link
                  href={`/requests/${request.id}`}
                  className="hover:underline"
                >
                  {request.title}
                </Link>
              </TableCell>
              <TableCell>{request.team}</TableCell>
              <TableCell>
                <Badge variant={priorityVariant[request.priority]}>
                  {request.priority}
                </Badge>
              </TableCell>
              <TableCell>
                <Badge variant={statusVariant[request.status]}>
                  {request.status}
                </Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {formatCreatedAt(request.createdAt)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
