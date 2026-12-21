import { describe, expect, it } from "vitest";

import { createRequest } from "@/lib/requests";

import { POST } from "./route";

describe.skipIf(!process.env.ANTHROPIC_API_KEY)(
  "POST /api/generate live model",
  () => {
    it("streams an operations dashboard containing a real request title", async () => {
      const marker = `Day9 live printer ${Date.now()}`;
      const created = await createRequest({
        title: marker,
        details: "The generated dashboard test printer is offline.",
        team: "operations",
        priority: "high",
      });
      expect(created.success).toBe(true);

      const response = await POST(
        new Request("http://localhost/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt:
              "Build an operations dashboard with KPI cards, a chart or table, and the latest requests. Include the latest request titles.",
          }),
        }),
      );

      expect(response.status).toBe(200);
      const text = await response.text();

      expect(text).toContain("/root");
      expect(text).toMatch(/Table|BarChart|PieChart|Metric/);
      expect(text).toContain(marker);
    }, 180_000);
  },
);
