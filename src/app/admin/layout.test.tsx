import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import AdminLayout from "./layout";

describe("AdminLayout", () => {
  it("左侧导航含 Overview 与 Settings，右侧渲染 children", () => {
    const html = renderToStaticMarkup(
      <AdminLayout>
        <p>child content</p>
      </AdminLayout>,
    );

    expect(html).toContain('href="/admin"');
    expect(html).toContain(">Overview</a>");
    expect(html).toContain('href="/admin/settings"');
    expect(html).toContain(">Settings</a>");
    expect(html).toContain("child content");
  });
});
