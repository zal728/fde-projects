import { describe, expect, it } from "vitest";

import { formatToolError, formatToolStart } from "./tool-events";

describe("CLI tool event formatting", () => {
  it("prints tool name and arguments on one plain-text line", () => {
    const line = formatToolStart(
      {
        id: "call_1",
        name: "calculator",
        input: { expression: "0.18 * 2450" },
      },
      false,
    );

    expect(line).toBe('⚙ calculator {"expression":"0.18 * 2450"}');
  });

  it("prints readable tool errors without throwing", () => {
    const line = formatToolError(
      {
        id: "call_1",
        name: "calculator",
        input: { expression: "1 / 0" },
        output: "Division by zero is not allowed.",
        isError: true,
      },
      false,
    );

    expect(line).toContain("calculator failed");
    expect(line).toContain("Division by zero");
  });
});
