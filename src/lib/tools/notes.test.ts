import { describe, expect, it } from "vitest";

import { query } from "@/lib/db";

import { saveNote } from "./notes";

describe("saveNote", () => {
  it("inserts a note that can be queried back", async () => {
    const saved = await saveNote("The badge printer vendor is Northwind.");

    expect(saved.id).toBeTruthy();
    expect(saved.content).toContain("Northwind");

    const rows = await query<{ content: string }>(
      "select content from notes where id = $1",
      [saved.id],
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.content).toBe("The badge printer vendor is Northwind.");
  });
});
