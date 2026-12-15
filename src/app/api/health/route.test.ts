import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({
  connection: vi.fn(async () => {}),
}));

import { GET } from "./route";
import { healthResponseSchema } from "./types";

describe("GET /api/health", () => {
  it("报告形状包含 status / database / commit 三个键", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(healthResponseSchema.safeParse(json).success).toBe(true);
    expect(json).toEqual({
      status: "ok",
      database: "ok",
      commit: expect.any(String),
    });
    expect(Object.keys(json).sort()).toEqual(["commit", "database", "status"]);
  });
});
