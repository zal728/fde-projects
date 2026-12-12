import { Button } from "@/components/ui/button";
import {
  statusTransitions,
  type Request,
  type RequestStatus,
} from "@/lib/requests";

import { setStatus } from "./actions";

const labels: Record<RequestStatus, string> = {
  open: "Reopen",
  in_progress: "Mark in progress",
  done: "Mark done",
};

/**
 * 状态按钮：共用一个 form，每个按钮带自己的 formAction。
 * 用原生 submit + Server Action，没有 JavaScript 也能改状态。
 */
export function StatusActions({ request }: { request: Request }) {
  return (
    <form className="mt-10 flex flex-wrap gap-2">
      {statusTransitions(request.status).map((status) => (
        <Button
          key={status}
          type="submit"
          variant="outline"
          formAction={setStatus.bind(null, request.id, status)}
        >
          {labels[status]}
        </Button>
      ))}
    </form>
  );
}
