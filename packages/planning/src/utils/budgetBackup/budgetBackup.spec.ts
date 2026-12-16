import { describe, expect, it } from "vitest";
import type { BudgetCategoryTree, BudgetRule } from "../../api/budget";
import { budgetBackupFileName, parseBudgetBackup, toBudgetBackup } from "./budgetBackup";

const categories: BudgetCategoryTree = {
  expense: [
    {
      id: "shopping",
      name: "Shopping",
      icon: "shopping-bag",
      color: 1,
      subcategories: [{ id: "groceries", name: "Groceries", icon: "coffee" }, { id: "clothes", name: "Clothes" }],
    },
  ],
  income: [{ id: "salary", name: "Salary", icon: "wallet", color: 3, subcategories: [] }],
};
const rules: BudgetRule[] = [
  { type: "expense", payeeKeywords: ["biedronka"], descriptionKeywords: [], categoryId: "groceries" },
  {
    type: "income",
    account: "61109010140000071219812874",
    payeeKeywords: [],
    descriptionKeywords: ["wynagrodzenie"],
    categoryId: "salary",
    payee: "ACME",
  },
];
const keywordRule = (keyword: string, categoryId: string): BudgetRule => ({
  type: "expense",
  payeeKeywords: [keyword],
  descriptionKeywords: [],
  categoryId,
});

describe("budgetBackup", () => {
  it("round-trips the categories and rules through the file's text", () => {
    const text = JSON.stringify(toBudgetBackup({ categories, rules }, new Date("2026-12-11T10:00:00Z")));

    expect(JSON.parse(text)).toMatchObject({ format: "flaner-budget-categories-rules", version: 2, exportedAt: "2026-12-11T10:00:00.000Z" });
    expect(parseBudgetBackup(text)).toEqual({ categories, rules });
  });

  it("holds only what was picked: categories alone, or rules alone checked against the current tree", () => {
    expect(parseBudgetBackup(JSON.stringify(toBudgetBackup({ categories })))).toEqual({ categories });
    const stray = keywordRule("lidl", "gone");
    expect(parseBudgetBackup(JSON.stringify(toBudgetBackup({ rules: [...rules, stray] })), categories)).toEqual({ rules });
  });

  it("names the file after the day of the export", () => {
    expect(budgetBackupFileName(new Date(2026, 11, 3))).toBe("flaner-budget-categories-rules-2026-12-03.json");
  });

  it("refuses anything that is not a backup", () => {
    const backup = toBudgetBackup({ categories, rules });
    expect(parseBudgetBackup("not json")).toBeNull();
    expect(parseBudgetBackup(JSON.stringify({ hello: "world" }))).toBeNull();
    expect(parseBudgetBackup(JSON.stringify({ ...backup, version: 3 }))).toBeNull();
    // Holding neither
    expect(parseBudgetBackup(JSON.stringify(toBudgetBackup({})))).toBeNull();
    // An unknown icon or colour, or a category id used twice
    const badIcon = { ...categories, income: [{ ...categories.income[0], icon: "rocket" }] };
    expect(parseBudgetBackup(JSON.stringify({ ...backup, categories: badIcon }))).toBeNull();
    const badColor = { ...categories, income: [{ ...categories.income[0], color: 9 }] };
    expect(parseBudgetBackup(JSON.stringify({ ...backup, categories: badColor }))).toBeNull();
    // A rule with both an account and payee keywords, or with neither, or with an empty keyword
    const both = { ...rules[1], payeeKeywords: ["acme"] };
    expect(parseBudgetBackup(JSON.stringify({ ...backup, rules: [both] }))).toBeNull();
    const neither = { ...rules[0], payeeKeywords: [] };
    expect(parseBudgetBackup(JSON.stringify({ ...backup, rules: [neither] }))).toBeNull();
    const empty = { ...rules[0], descriptionKeywords: [""] };
    expect(parseBudgetBackup(JSON.stringify({ ...backup, rules: [empty] }))).toBeNull();
    const twice = { ...categories, income: [{ ...categories.income[0], id: "shopping" }] };
    expect(parseBudgetBackup(JSON.stringify({ ...backup, categories: twice }))).toBeNull();
  });

  it("restores a version 1 file's categories only; a rules-only version 1 file is nothing to restore", () => {
    const v1Rules = [{ kind: "keyword", key: "biedronka", type: "expense", categoryId: "groceries" }];
    const v1 = { format: "flaner-budget-categories-rules", version: 1, exportedAt: "2026-12-01T10:00:00.000Z" };
    expect(parseBudgetBackup(JSON.stringify({ ...v1, categories, rules: v1Rules }))).toEqual({ categories });
    expect(parseBudgetBackup(JSON.stringify({ ...v1, rules: v1Rules }), categories)).toBeNull();
  });

  it("drops rules whose category the file's tree does not have (or has under the other type)", () => {
    const stray: BudgetRule[] = [
      ...rules,
      keywordRule("lidl", "gone"),
      keywordRule("acme", "salary"),
    ];
    expect(parseBudgetBackup(JSON.stringify(toBudgetBackup({ categories, rules: stray })))?.rules).toEqual(rules);
  });
});
