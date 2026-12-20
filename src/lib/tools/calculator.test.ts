import { describe, expect, it } from "vitest";

import { calculateExpression, calculatorTool } from "./calculator";

describe("calculator", () => {
  it("tells the model how to encode percentages and natural language", () => {
    expect(calculatorTool.description).toContain("0.18 * 2450");
    expect(calculatorTool.description).toContain('"of"');
  });

  it("respects operator precedence and parentheses", () => {
    expect(calculateExpression("2 + 3 * 4")).toBe("14");
    expect(calculateExpression("(2 + 3) * 4")).toBe("20");
    expect(calculateExpression("10 / 4")).toBe("2.5");
  });

  it("supports modulo, power, decimals, and unary signs", () => {
    expect(calculateExpression("17 % 5")).toBe("2");
    expect(calculateExpression("2 ^ 3 ^ 2")).toBe("512");
    expect(calculateExpression("-3 + 2")).toBe("-1");
    expect(calculateExpression("0.18 * 2450")).toBe("441");
  });

  it("returns model-friendly errors", async () => {
    await expect(calculatorTool.run({ expression: "1 / 0" })).rejects.toThrow(
      /division by zero/i,
    );
    await expect(calculatorTool.run({ expression: "2 +" })).rejects.toThrow(
      /ended unexpectedly/i,
    );
    await expect(calculatorTool.run({ expression: "(2 + 3" })).rejects.toThrow(
      /closing parenthesis/i,
    );
    await expect(calculatorTool.run({ expression: "2 + abc" })).rejects.toThrow(
      /unsupported character/i,
    );
  });
});
