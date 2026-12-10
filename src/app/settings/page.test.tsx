import { describe, expect, it } from "vitest";

import LegacySettingsPage from "./page";

describe("legacy /settings", () => {
  it("重定向到 /admin/settings（redirect 抛 NEXT_REDIRECT）", () => {
    let digest: string | undefined;
    try {
      LegacySettingsPage();
    } catch (error) {
      digest = (error as { digest?: string }).digest;
    }
    expect(digest).toContain("NEXT_REDIRECT");
    expect(digest).toContain("/admin/settings");
  });
});
