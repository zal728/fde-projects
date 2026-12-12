import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Request } from "@/lib/requests";

import { RequestsTable } from "./requests-table";

function makeRequest(overrides: Partial<Request>): Request {
  return {
    id: "id-1",
    title: "Repair laptop",
    details: "",
    team: "operations",
    priority: "normal",
    status: "open",
    createdAt: "2026-12-11T08:00:00.000Z",
    ...overrides,
  };
}

describe("RequestsTable", () => {
  it("按传入顺序展示行（newest 在前）并带 priority/status Badge", () => {
    const markup = renderToStaticMarkup(
      <RequestsTable
        requests={[
          makeRequest({ id: "new", title: "Second request", priority: "high" }),
          makeRequest({ id: "old", title: "First request", status: "done" }),
        ]}
      />,
    );
    expect(markup.indexOf("Second request")).toBeLessThan(
      markup.indexOf("First request"),
    );
    expect(markup).toContain(">high</span>");
    expect(markup).toContain(">done</span>");
    expect(markup).toContain("2026-12-11 08:00 UTC");
  });

  it("每条标题链接到自己的详情页", () => {
    const markup = renderToStaticMarkup(
      <RequestsTable requests={[makeRequest({ id: "req-42" })]} />,
    );
    expect(markup).toContain('href="/requests/req-42"');
    expect(markup).toContain("Repair laptop</a>");
  });

  it("空态给文案和去表单的按钮", () => {
    const markup = renderToStaticMarkup(<RequestsTable requests={[]} />);
    expect(markup).toContain("No requests yet.");
    expect(markup).toContain('href="/requests/new"');
    expect(markup).not.toContain("<table");
  });
});
