"use client";

import { useUIStream } from "@json-render/react";
import { useState, type FormEvent } from "react";

import { GeneratedUI } from "@/components/generated-ui";
import { cn } from "cn";

const scenarios = [
  {
    label: "Operations dashboard",
    prompt:
      "Build an operations dashboard from the current request summary. Show total, open, in-progress and done KPI cards, open requests by team and priority charts, status breakdown, and a latest-requests table. Use only the supplied numbers.",
  },
  {
    label: "Request intake form",
    prompt:
      "Build a new request intake form with title, details, team and priority fields, clear labels, a submit button using submit_request, and an area for validation and submission messages. Bind fields to /form and use normal as the default priority.",
  },
  {
    label: "Request timeline",
    prompt:
      "Build a timeline of the latest requests, newest first. Each item should show title, team, priority, status and created time. Add status filter tabs if they improve readability.",
  },
] as const;

const refinements = [
  "Change the team distribution chart to a pie chart while keeping the rest unchanged.",
  "Add status filter tabs to the latest requests table or timeline.",
  "Make the form description shorter and keep the layout compact.",
] as const;

/** 生成式运营界面工作台，提供示例提示、修改输入框和实时预览。 */
export function Generator() {
  const [prompt, setPrompt] = useState<string>(scenarios[0].prompt);
  const [followUp, setFollowUp] = useState("");
  const { spec, isStreaming, error, send } = useUIStream({
    api: "/api/generate",
  });

  /** 根据示例或用户描述生成第一版页面。 */
  function submitPrompt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = prompt.trim();
    if (!text || isStreaming) return;
    void send(text);
  }

  /** 携带当前 Spec 提交修改要求，让模型输出增量更新。 */
  function submitFollowUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = followUp.trim();
    if (!text || isStreaming || !spec) return;
    void send(text, { previousSpec: spec });
    setFollowUp("");
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={submitPrompt}
        className="rounded-xl border bg-card p-4 shadow-sm"
      >
        <label htmlFor="generate-prompt" className="text-sm font-medium">
          Describe the page you want
        </label>
        <textarea
          id="generate-prompt"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          className="mt-2 min-h-24 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring"
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={isStreaming || !prompt.trim()}
            className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {isStreaming ? "Generating…" : "Generate UI"}
          </button>
          {scenarios.map((scenario) => (
            <button
              key={scenario.label}
              type="button"
              disabled={isStreaming}
              onClick={() => setPrompt(scenario.prompt)}
              className="inline-flex h-9 items-center rounded-lg border bg-background px-3 text-sm text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              {scenario.label}
            </button>
          ))}
        </div>
      </form>

      {spec?.root ? (
        <form
          onSubmit={submitFollowUp}
          className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-4 sm:flex-row sm:items-center"
        >
          <input
            value={followUp}
            onChange={(event) => setFollowUp(event.target.value)}
            placeholder="Ask for a change, e.g. make the team chart a pie chart"
            className="h-10 flex-1 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring"
          />
          <button
            type="submit"
            disabled={isStreaming || !followUp.trim()}
            className={cn(
              "inline-flex h-10 items-center justify-center rounded-lg bg-secondary px-4 text-sm font-medium",
              "disabled:opacity-50",
            )}
          >
            Update current page
          </button>
          <div className="flex flex-wrap gap-2 sm:hidden">
            {refinements.map((item) => (
              <button
                key={item}
                type="button"
                disabled={isStreaming}
                onClick={() => setFollowUp(item)}
                className="text-xs text-muted-foreground underline"
              >
                {item}
              </button>
            ))}
          </div>
        </form>
      ) : null}

      {spec?.root ? (
        <div className="hidden flex-wrap gap-2 sm:flex">
          {refinements.map((item) => (
            <button
              key={item}
              type="button"
              disabled={isStreaming}
              onClick={() => setFollowUp(item)}
              className="rounded-full border px-3 py-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              {item}
            </button>
          ))}
        </div>
      ) : null}

      <GeneratedUI spec={spec} isStreaming={isStreaming} error={error} />
    </div>
  );
}
