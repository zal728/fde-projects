import { describe, expect, it } from "vitest";

import { catalogPromptRules, workbotCatalog } from "./catalog";

const expectedComponents = [
  "Page",
  "Stack",
  "Grid",
  "Card",
  "Heading",
  "Text",
  "Metric",
  "Progress",
  "Badge",
  "Alert",
  "Table",
  "BarChart",
  "LineChart",
  "PieChart",
  "Timeline",
  "Tabs",
  "Form",
  "Input",
  "Textarea",
  "Select",
  "Checkbox",
  "Button",
];

describe("WorkBot generative UI catalog", () => {
  it("contains at least 22 approved components", () => {
    expect(workbotCatalog.componentNames.length).toBeGreaterThanOrEqual(22);
    for (const name of expectedComponents) {
      expect(workbotCatalog.componentNames).toContain(name);
    }
  });

  it("declares submit_request", () => {
    expect(workbotCatalog.actionNames).toContain("submit_request");
  });

  it("prompt names the main components, action and binding rules", () => {
    const prompt = workbotCatalog.prompt({
      customRules: catalogPromptRules,
    });

    for (const name of ["Table", "BarChart", "Timeline", "Form", "Button"]) {
      expect(prompt).toContain(name);
    }
    expect(prompt).toContain("submit_request");
    expect(prompt).toContain("/form/title");
    expect(prompt).toContain("/api/requests");
  });
});
