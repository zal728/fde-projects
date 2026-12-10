import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { config } from "@/lib/config";

import AdminSettingsPage from "./page";

describe("/admin/settings", () => {
  it("保留 Deployment 卡片与 commit 展示", () => {
    const html = renderToStaticMarkup(<AdminSettingsPage />);
    expect(html).toContain("Deployment");
    expect(html).toContain(config.commit);
    expect(html).toContain(">Settings</h1>");
  });
});
