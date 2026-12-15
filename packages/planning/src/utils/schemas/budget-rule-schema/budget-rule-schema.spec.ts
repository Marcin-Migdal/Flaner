import { describe, expect, it } from "vitest";
import { getBudgetRuleSchema } from "./budget-rule-schema";

const schema = getBudgetRuleSchema((key) => key);

describe("budget rule schema", () => {
  it("needs an account number or a payee keyword; description keywords alone are not enough", () => {
    const rule = { categoryId: "home", matchByAccount: false, payeeKeywords: [], descriptionKeywords: ["czynsz"] };

    expect(schema.safeParse(rule).error?.issues).toMatchObject([
      { path: ["payeeKeywords"], message: "budget.validation.ruleCounterpartyRequired" },
    ]);
    expect(schema.safeParse({ ...rule, matchByAccount: true }).success).toBe(true);
    expect(schema.safeParse({ ...rule, payeeKeywords: ["jan"] }).success).toBe(true);
  });
});
