"use client";

import { useActionState } from "react";

import {
  submitRequest,
  type RequestFormState,
} from "@/app/requests/new/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

// "use server" 模块只能导出 async 函数，初始状态放在客户端侧。
const initialRequestFormState: RequestFormState = { errors: {} };

const selectClassName =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

function FieldError({ messages }: { messages?: string[] }) {
  if (!messages || messages.length === 0) return null;
  return <p className="text-sm text-destructive">{messages[0]}</p>;
}

/**
 * 提交请求表单。下拉用原生 select（不依赖 Radix/Base UI 的 JS），
 * 配合 form action 保证禁用 JavaScript 时仍能提交。
 * 输入为非受控组件：校验失败重渲染时 DOM 里已填的内容不丢。
 */
export function RequestForm() {
  const [state, formAction, pending] = useActionState(
    submitRequest,
    initialRequestFormState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label htmlFor="title" className="text-sm font-medium">
          Title
        </label>
        <Input
          id="title"
          name="title"
          maxLength={120}
          aria-invalid={Boolean(state.errors.title)}
        />
        <FieldError messages={state.errors.title} />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="details" className="text-sm font-medium">
          Details
        </label>
        <Textarea
          id="details"
          name="details"
          rows={4}
          aria-invalid={Boolean(state.errors.details)}
        />
        <FieldError messages={state.errors.details} />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="team" className="text-sm font-medium">
            Team
          </label>
          <select
            id="team"
            name="team"
            defaultValue="operations"
            className={selectClassName}
          >
            <option value="operations">operations</option>
            <option value="finance">finance</option>
            <option value="support">support</option>
          </select>
          <FieldError messages={state.errors.team} />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="priority" className="text-sm font-medium">
            Priority
          </label>
          <select
            id="priority"
            name="priority"
            defaultValue="normal"
            className={selectClassName}
          >
            <option value="low">low</option>
            <option value="normal">normal</option>
            <option value="high">high</option>
          </select>
          <FieldError messages={state.errors.priority} />
        </div>
      </div>

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Submitting…" : "Submit request"}
        </Button>
      </div>
    </form>
  );
}
