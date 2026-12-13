import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../../../public/locales/en/planning.json";
import * as budgetApi from "../../../../api/budget";
import type { BudgetCategoryTree, BudgetRule, UnlockedBudget } from "../../../../api/budget";
import { BudgetProvider, useBudgetSession } from "../../../../context/BudgetContext";
import { ruleId } from "../../../../utils/categorizationRules";
import { BudgetRulesSection } from "./BudgetRulesSection";

vi.mock("../../../../api/budget", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../../api/budget")>()),
  getBudgetCategories: vi.fn(),
  getBudgetRules: vi.fn(),
  editBudgetRule: vi.fn(),
  deleteBudgetRule: vi.fn(),
}));

const i18n = createTestI18n({ en: { planning: en } });

let budget: UnlockedBudget;
beforeAll(async () => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  budget = { uid: "user-1", keyId: "key-1", userKey };
});

const categories: BudgetCategoryTree = {
  expense: [
    { id: "shopping", name: "Shopping", icon: "shopping-bag", color: 1, subcategories: [{ id: "groceries", name: "Groceries" }] },
    { id: "home", name: "Home", icon: "house", color: 2, subcategories: [] },
  ],
  income: [{ id: "salary", name: "Salary", icon: "wallet", color: 3, subcategories: [] }],
};

const rules: BudgetRule[] = [
  { type: "expense", payeeKeywords: ["biedronka warszawa"], descriptionKeywords: [], categoryId: "groceries" },
  {
    type: "expense",
    account: "61109010140000071219812874",
    payeeKeywords: [],
    descriptionKeywords: ["czynsz"],
    categoryId: "home",
    payee: "Landlord",
  },
  { type: "income", payeeKeywords: ["acme", "payroll"], descriptionKeywords: [], categoryId: "salary" },
];

const setUp = (stored: BudgetRule[] = rules) => {
  vi.mocked(budgetApi.getBudgetCategories).mockResolvedValue(categories);
  vi.mocked(budgetApi.getBudgetRules).mockResolvedValue(stored);
  vi.mocked(budgetApi.editBudgetRule).mockResolvedValue([]);
  vi.mocked(budgetApi.deleteBudgetRule).mockResolvedValue([]);
};

// Stands in for the Budget gate: the section renders once the budget is unlocked
const Unlocked = ({ children }: { children: ReactNode }) => {
  const { budget: unlocked, setBudget } = useBudgetSession();
  useEffect(() => setBudget(budget), [setBudget]);
  return unlocked ? children : null;
};

const renderSection = async () => {
  renderWithProviders(
    <BudgetProvider>
      <Unlocked>
        <BudgetRulesSection />
      </Unlocked>
    </BudgetProvider>,
    { i18nInstance: i18n, user: createMockUser({ uid: "user-1" }) },
  );
  await screen.findByRole("heading", { name: "Categorization rules" });
  return userEvent.setup();
};

describe("BudgetRulesSection", () => {
  beforeEach(() => setUp());
  afterEach(() => vi.clearAllMocks());

  it("lists each rule's counterparty, its description keywords and its category; account numbers are masked", async () => {
    await renderSection();

    const [acme, keyword, landlord] = screen.getAllByRole("listitem");
    expect(within(acme).getByText("acme")).toBeInTheDocument();
    expect(within(acme).getByText("payroll")).toBeInTheDocument();
    expect(within(acme).getByText("Income")).toBeInTheDocument();
    expect(within(acme).queryByText("Description contains")).not.toBeInTheDocument();
    expect(within(keyword).getByText("biedronka warszawa")).toBeInTheDocument();
    expect(within(keyword).getByText("Shopping / Groceries")).toBeInTheDocument();
    expect(within(landlord).getByText("Landlord")).toBeInTheDocument();
    expect(within(landlord).getByText("•••• 2874")).toBeInTheDocument();
    expect(within(landlord).getByText("Description contains")).toBeInTheDocument();
    expect(within(landlord).getByText("czynsz")).toBeInTheDocument();
    expect(screen.queryByText(/61109010140000071219812874/)).not.toBeInTheDocument();
  });

  it("groups the rules by category in the tree's order, searched the same way", async () => {
    const events = await renderSection();
    // The groups (the section itself is a region too, named by its heading)
    const groupNames = () => screen.getAllByRole("region").flatMap((group) => group.getAttribute("aria-label") ?? []);

    await events.click(screen.getByRole("tab", { name: "By category" }));
    expect(groupNames()).toEqual([
      "Shopping / Groceries",
      "Home",
      "Salary",
    ]);
    expect(within(screen.getByRole("region", { name: "Home" })).getByText("Landlord")).toBeInTheDocument();

    await events.type(screen.getByRole("searchbox", { name: "Search rules" }), "acme");
    expect(groupNames()).toEqual(["Salary"]);
  });

  it("filters by category, a main category matching its subcategories too, in both views", async () => {
    const events = await renderSection();

    await events.click(screen.getByRole("button", { name: "All categories" }));
    await events.click(await screen.findByRole("menuitemcheckbox", { name: /^Shopping/ }));
    await events.keyboard("{Escape}");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("biedronka warszawa")).toBeInTheDocument();

    await events.click(screen.getByRole("tab", { name: "By category" }));
    expect(screen.getByRole("region", { name: "Shopping / Groceries" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Home" })).not.toBeInTheDocument();
  });

  it("searches by counterparty, description keyword and category", async () => {
    const events = await renderSection();
    const search = screen.getByRole("searchbox", { name: "Search rules" });

    await events.type(search, "home");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Landlord")).toBeInTheDocument();

    await events.clear(search);
    await events.type(search, "czyn");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Landlord")).toBeInTheDocument();

    await events.clear(search);
    await events.type(search, "payroll");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);

    await events.clear(screen.getByRole("searchbox", { name: "Search rules" }));
    await events.type(screen.getByRole("searchbox", { name: "Search rules" }), "lidl");
    expect(screen.getByText("No matching rules")).toBeInTheDocument();
  });

  it("changes a rule's category and deletes a rule", async () => {
    const events = await renderSection();

    await events.type(screen.getByLabelText("Category for Landlord"), "Shop");
    await events.click(screen.getByRole("option", { name: "Shopping" }));
    await events.click(screen.getByRole("button", { name: "Delete the rule for acme, payroll" }));

    await waitFor(() => expect(budgetApi.deleteBudgetRule).toHaveBeenCalledWith(budget, ruleId(rules[2])));
    expect(budgetApi.editBudgetRule).toHaveBeenCalledWith(budget, ruleId(rules[1]), { categoryId: "shopping" });
  });

  it("explains how rules appear while there are none", async () => {
    setUp([]);
    await renderSection();

    expect(screen.getByText("No rules yet")).toBeInTheDocument();
  });
});
