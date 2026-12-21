import { describe, expect, it } from "vitest";

import { createToolRegistry, ToolRegistry, toolInputSchema } from "../tools";
import { calculatorTool } from "./calculator";

describe("ToolRegistry", () => {
  it("registers web_search when Brave or SerpApi is configured", () => {
    const withoutSearch = createToolRegistry({
      braveApiKey: "",
      serpApiKey: "",
    });
    expect(withoutSearch.names()).toEqual(
      expect.arrayContaining(["calculator", "read_url", "save_note"]),
    );
    expect(withoutSearch.names()).not.toContain("web_search");

    const withBrave = createToolRegistry({ braveApiKey: "brave-test-key" });
    expect(withBrave.names()).toContain("web_search");

    const withSerpApi = createToolRegistry({ serpApiKey: "serp-test-key" });
    expect(withSerpApi.names()).toContain("web_search");
  });

  it("converts Zod input schema to a strict JSON schema without $schema", () => {
    const schema = toolInputSchema(calculatorTool);

    expect(schema.$schema).toBeUndefined();
    expect(schema.type).toBe("object");
    expect(schema.required).toEqual(["expression"]);
    expect(schema.additionalProperties).toBe(false);
    expect(schema.properties?.expression).toBeTruthy();
  });

  it("returns readable results for unknown tools, invalid input, and success", async () => {
    const registry = createToolRegistry({
      braveApiKey: "",
      serpApiKey: "",
    });

    const unknown = await registry.execute("missing_tool", {});
    expect(unknown.ok).toBe(false);
    expect(unknown.output).toContain('Unknown tool "missing_tool"');

    const invalid = await registry.execute("calculator", { wrongField: true });
    expect(invalid.ok).toBe(false);
    expect(invalid.output).toContain("Invalid input for calculator");

    const success = await registry.execute("calculator", {
      expression: "0.18 * 2450",
    });
    expect(success).toEqual({ ok: true, output: "441" });
  });

  it("catches thrown tool errors and returns them as tool results", async () => {
    const registry = new ToolRegistry();

    registry.register({
      name: "broken",
      description: "always throws",
      input: calculatorTool.input,
      run() {
        throw new Error("database is unavailable");
      },
    });

    const result = await registry.execute("broken", { expression: "1 + 1" });
    expect(result.ok).toBe(false);
    expect(result.output).toContain("database is unavailable");
  });
});
