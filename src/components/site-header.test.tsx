import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SiteHeader } from "./site-header";

describe("SiteHeader", () => {
  it("包含产品名和导航链接", () => {
    const html = renderToStaticMarkup(<SiteHeader />);

    expect(html).toContain("WorkBot");
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/requests"');
    expect(html).toContain(">Requests</a>");
    expect(html).toContain('href="/policies"');
    expect(html).toContain(">Policies</a>");
    expect(html).toContain('href="/admin"');
    expect(html).toContain(">Admin</a>");
    expect(html).toContain('href="/admin/settings"');
  });
});
