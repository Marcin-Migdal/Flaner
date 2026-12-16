import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createElement, useEffect, type ComponentProps, type ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../../../public/locales/en/planning.json";
import ui from "../../../../../public/locales/en/ui.json";
import * as budgetApi from "../../../../api/budget";
import type { BudgetCategoryTree, BudgetRule, UnlockedBudget } from "../../../../api/budget";
import { BudgetProvider, useBudgetSession } from "../../../../context/BudgetContext";
import { editRule, ruleId } from "../../../../utils/categorizationRules";
import { BudgetRulesSection } from "./BudgetRulesSection";

vi.mock("../../../../api/budget", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../../api/budget")>()),
  getBudgetCategories: vi.fn(),
  getBudgetRules: vi.fn(),
  editBudgetRule: vi.fn(),
  deleteBudgetRule: vi.fn(),
}));

const i18n = createTestI18n({ en: { planning: en, ui } });

// Counts each rule row's renders: its category picker renders exactly when the row does
const pickerRenders = vi.hoisted(() => new Map<string, number>());
vi.mock("../../../../components/CategoryPicker", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../components/CategoryPicker")>();
  return {
    ...actual,
    CategoryPicker: (props: ComponentProps<typeof actual.CategoryPicker>) => {
      const name = props["aria-label"] ?? "";
      pickerRenders.set(name, (pickerRenders.get(name) ?? 0) + 1);
      return createElement(actual.CategoryPicker, props);
    },
  };
});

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
  beforeEach(() => {
    setUp();
    pickerRenders.clear();
  });
  afterEach(() => vi.clearAllMocks());

  it("lists each rule's counterparty, its description keywords and its category; account numbers are masked", async () => {
    await renderSection();

    const [acme, keyword, landlord] = screen.getAllByRole("listitem");
    expect(within(acme).getByDisplayValue("acme")).toBeInTheDocument();
    expect(within(acme).getByDisplayValue("payroll")).toBeInTheDocument();
    expect(within(acme).getByText("Payee keywords · Income")).toBeInTheDocument();
    expect(within(acme).getByText("Any description")).toBeInTheDocument();
    expect(within(keyword).getByDisplayValue("biedronka warszawa")).toBeInTheDocument();
    expect(within(keyword).getByText("Shopping / Groceries")).toBeInTheDocument();
    expect(within(landlord).getByText("Landlord")).toBeInTheDocument();
    expect(within(landlord).getByText("Account •••• 2874 · Expense")).toBeInTheDocument();
    expect(within(landlord).getByDisplayValue("czynsz")).toBeInTheDocument();
    expect(within(landlord).queryByText("Any description")).not.toBeInTheDocument();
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
    expect(screen.getByDisplayValue("biedronka warszawa")).toBeInTheDocument();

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
    await events.click(screen.getByRole("option", { name: "Shopping / Groceries" }));
    await events.click(screen.getByRole("button", { name: "Delete the rule for acme, payroll" }));

    await waitFor(() => expect(budgetApi.deleteBudgetRule).toHaveBeenCalledWith(budget, ruleId(rules[2])));
    expect(budgetApi.editBudgetRule).toHaveBeenCalledWith(budget, ruleId(rules[1]), { categoryId: "groceries" });
  });

  describe("keywords in the row", () => {
    const field = (keyword: string) => screen.getByDisplayValue(keyword);
    // As the server applies them: one edit at a time
    const stored = () => {
      let current = rules;
      vi.mocked(budgetApi.getBudgetRules).mockImplementation(async () => current);
      vi.mocked(budgetApi.editBudgetRule).mockImplementation(async (_budget, id, changes) => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        current = editRule(current, id, changes);
        return current;
      });
      return () => current;
    };

    it("saves an edited keyword on blur, normalized, and keeps the row where it was", async () => {
      stored();
      const events = await renderSection();

      await events.clear(field("biedronka warszawa"));
      await events.type(screen.getByRole("textbox", { name: /^Keyword biedronka warszawa of the rule/ }), "ZABKA 24");
      expect(budgetApi.editBudgetRule).not.toHaveBeenCalled();
      await events.tab();

      await waitFor(() =>
        expect(budgetApi.editBudgetRule).toHaveBeenCalledWith(budget, ruleId(rules[0]), { payeeKeywords: ["zabka"] }),
      );
      expect(field("zabka")).toBeInTheDocument();
      expect(within(screen.getAllByRole("listitem")[1]).getByDisplayValue("zabka")).toBeInTheDocument();
    });

    it("saves quick edits of several keywords of one rule, without losing the focus", async () => {
      const current = stored();
      const events = await renderSection();

      await events.clear(field("acme"));
      await events.type(screen.getByRole("textbox", { name: /^Keyword acme of the rule/ }), "corp");
      await events.tab();
      expect(field("payroll")).toHaveFocus();
      await events.keyboard("{End}s");
      await events.tab();

      await waitFor(() => expect(current().at(-1)?.payeeKeywords).toEqual(["corp", "payrolls"]));
      expect(current()).toHaveLength(3);
    });

    it("an emptied keyword or Escape brings the old one back", async () => {
      const events = await renderSection();

      await events.clear(field("czynsz"));
      await events.tab();
      expect(field("czynsz")).toBeInTheDocument();
      await events.type(field("czynsz"), "x{Escape}");
      expect(field("czynsz")).toBeInTheDocument();
      expect(budgetApi.editBudgetRule).not.toHaveBeenCalled();
    });
  });

  describe("edit dialog", () => {
    const openDialog = async (events: ReturnType<typeof userEvent.setup>, counterparty: string) => {
      await events.click(screen.getByRole("button", { name: `Edit the rule for ${counterparty}` }));
      return within(await screen.findByRole("dialog", { name: "Edit rule" }));
    };
    type Dialog = Awaited<ReturnType<typeof openDialog>>;
    const keywordsOf = (dialog: Dialog, label: string) => within(dialog.getByRole("group", { name: label }));
    const addKeyword = async (events: ReturnType<typeof userEvent.setup>, dialog: Dialog, label: string, text: string) => {
      const list = keywordsOf(dialog, label);
      await events.click(list.getByRole("button", { name: "Add keyword" }));
      await events.type(list.getByRole("textbox", { name: "Keyword" }), `${text}{Enter}`);
    };
    const save = (events: ReturnType<typeof userEvent.setup>, dialog: Dialog) =>
      events.click(dialog.getByRole("button", { name: "Save" }));
    const isClosed = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    it("saves a new category, keeping the account and the description keywords", async () => {
      const events = await renderSection();
      const dialog = await openDialog(events, "Landlord");

      expect(dialog.getByText("Expense rule · learned from Landlord")).toBeInTheDocument();
      await events.type(dialog.getByLabelText("Category"), "Shop");
      await events.click(screen.getByRole("option", { name: "Shopping / Groceries" }));
      await save(events, dialog);

      await isClosed();
      expect(budgetApi.editBudgetRule).toHaveBeenCalledWith(budget, ruleId(rules[1]), {
        categoryId: "groceries",
        descriptionKeywords: ["czynsz"],
      });
    });

    it("turning the account off prefills the cleaned payee and saves a keyword rule", async () => {
      const landlord: BudgetRule = { ...rules[1], payee: "LANDLORD 12 WARSZAWA POL" };
      setUp([landlord]);
      const events = await renderSection();
      const dialog = await openDialog(events, "LANDLORD 12 WARSZAWA POL");

      expect(dialog.queryByRole("group", { name: "Payee keywords" })).not.toBeInTheDocument();
      await events.click(dialog.getByRole("checkbox", { name: "Match by account number" }));
      expect(keywordsOf(dialog, "Payee keywords").getByText("landlord warszawa")).toBeInTheDocument();
      await save(events, dialog);

      await isClosed();
      expect(budgetApi.editBudgetRule).toHaveBeenCalledWith(budget, ruleId(landlord), {
        account: false,
        categoryId: "home",
        payeeKeywords: ["landlord warszawa"],
        descriptionKeywords: ["czynsz"],
      });
    });

    it("turning the account back on before saving keeps the account rule", async () => {
      const events = await renderSection();
      const dialog = await openDialog(events, "Landlord");

      await events.click(dialog.getByRole("checkbox", { name: "Match by account number" }));
      await addKeyword(events, dialog, "Payee keywords", "flat");
      await events.click(dialog.getByRole("checkbox", { name: "Match by account number" }));
      expect(dialog.queryByRole("group", { name: "Payee keywords" })).not.toBeInTheDocument();
      await save(events, dialog);

      await isClosed();
      expect(budgetApi.editBudgetRule).toHaveBeenCalledWith(budget, ruleId(rules[1]), {
        categoryId: "home",
        descriptionKeywords: ["czynsz"],
      });
    });

    it("adds, edits and removes payee and description keywords, normalized", async () => {
      const events = await renderSection();
      const dialog = await openDialog(events, "acme, payroll");
      const payee = keywordsOf(dialog, "Payee keywords");

      await events.click(payee.getByRole("button", { name: "Remove keyword payroll" }));
      await events.click(payee.getByRole("button", { name: "acme" }));
      await events.clear(payee.getByRole("textbox", { name: "Keyword" }));
      await events.type(payee.getByRole("textbox", { name: "Keyword" }), "ACME 24 Corp{Enter}");
      await addKeyword(events, dialog, "Description contains", "Salary");
      await addKeyword(events, dialog, "Description contains", "Bonus");
      await events.click(dialog.getByRole("button", { name: "Remove keyword salary" }));
      await save(events, dialog);

      await isClosed();
      expect(budgetApi.editBudgetRule).toHaveBeenCalledWith(budget, ruleId(rules[2]), {
        account: false,
        categoryId: "salary",
        payeeKeywords: ["acme corp"],
        descriptionKeywords: ["bonus"],
      });
    });

    it("shortens a description keyword, so the rule matches every month", async () => {
      const rent: BudgetRule = { ...rules[1], descriptionKeywords: ["czynsz grudzien"] };
      setUp([rent]);
      const events = await renderSection();
      const dialog = await openDialog(events, "Landlord");

      await events.click(dialog.getByRole("button", { name: "czynsz grudzien" }));
      await events.clear(dialog.getByRole("textbox", { name: "Keyword" }));
      await events.type(dialog.getByRole("textbox", { name: "Keyword" }), "Czynsz");
      await save(events, dialog);

      await isClosed();
      expect(budgetApi.editBudgetRule).toHaveBeenCalledWith(budget, ruleId(rent), {
        categoryId: "home",
        descriptionKeywords: ["czynsz"],
      });
    });

    it("rejects an empty keyword, and Escape closes only its field", async () => {
      const events = await renderSection();
      const dialog = await openDialog(events, "Landlord");

      await addKeyword(events, dialog, "Description contains", "12 --");
      expect(dialog.getByText("Enter a word, not only numbers or symbols.")).toBeInTheDocument();
      await events.keyboard("{Escape}");

      expect(screen.getByRole("dialog", { name: "Edit rule" })).toBeInTheDocument();
      expect(dialog.queryByRole("textbox", { name: "Keyword" })).not.toBeInTheDocument();
      await events.keyboard("{Escape}");
      await isClosed();
      expect(budgetApi.editBudgetRule).not.toHaveBeenCalled();
    });

    it("refuses a rule with neither an account number nor a payee keyword", async () => {
      const events = await renderSection();
      const dialog = await openDialog(events, "biedronka warszawa");

      await events.click(dialog.getByRole("button", { name: "Remove keyword biedronka warszawa" }));
      await save(events, dialog);

      expect(
        await dialog.findByText("Add a payee keyword. A rule needs an account number or at least one payee keyword."),
      ).toBeInTheDocument();
      expect(budgetApi.editBudgetRule).not.toHaveBeenCalled();
    });

    it("an edit that makes the rule equal to another one replaces that rule", async () => {
      const general: BudgetRule = { type: "expense", payeeKeywords: ["biedronka"], descriptionKeywords: [], categoryId: "home" };
      let stored = [general, rules[0]];
      vi.mocked(budgetApi.getBudgetRules).mockImplementation(async () => stored);
      vi.mocked(budgetApi.editBudgetRule).mockImplementation(async (_budget, id, changes) => {
        stored = editRule(stored, id, changes);
        return stored;
      });
      const events = await renderSection();
      const dialog = await openDialog(events, "biedronka warszawa");

      await events.click(dialog.getByRole("button", { name: "biedronka warszawa" }));
      await events.clear(dialog.getByRole("textbox", { name: "Keyword" }));
      await events.type(dialog.getByRole("textbox", { name: "Keyword" }), "Biedronka{Enter}");
      await save(events, dialog);

      await isClosed();
      await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
      const row = within(screen.getByRole("listitem"));
      expect(row.getByDisplayValue("biedronka")).toBeInTheDocument();
      expect(row.getByText("Shopping / Groceries")).toBeInTheDocument();
    });
  });

  describe("on a phone", () => {
    beforeEach(() => vi.stubGlobal("innerWidth", 390));
    afterEach(() => vi.unstubAllGlobals());

    it("sums each rule up in one button; grouped, without the category its heading names", async () => {
      const events = await renderSection();

      const landlord = screen.getByRole("button", { name: /Landlord · Account •••• 2874.*and description: czynsz.*Home/ });
      expect(landlord).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /biedronka warszawa.*Shopping.*Groceries/ })).toBeInTheDocument();
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

      await events.click(screen.getByRole("tab", { name: "By category" }));
      const group = within(screen.getByRole("region", { name: "Shopping / Groceries" }));
      expect(group.getByRole("button", { name: "biedronka warszawa" })).toBeInTheDocument();
    });

    it("opens the edit dialog from the row, which deletes the rule", async () => {
      const events = await renderSection();

      await events.click(screen.getByRole("button", { name: /^acme, payroll/ }));
      const dialog = within(await screen.findByRole("dialog", { name: "Edit rule" }));
      await events.click(dialog.getByRole("button", { name: "Delete" }));

      await waitFor(() => expect(budgetApi.deleteBudgetRule).toHaveBeenCalledWith(budget, ruleId(rules[2])));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("explains how rules appear while there are none", async () => {
    setUp([]);
    await renderSection();

    expect(screen.getByText("No rules yet")).toBeInTheDocument();
  });

  it("re-renders only the edited rule, also once the refetch brings every rule back as a new object (#355)", async () => {
    let current = rules;
    // As a read decrypts them: new objects, the edited rule moved to the end
    vi.mocked(budgetApi.getBudgetRules).mockImplementation(async () => structuredClone(current));
    vi.mocked(budgetApi.editBudgetRule).mockImplementation(async (_budget, id, changes) => {
      current = editRule(current, id, changes);
      return current;
    });
    const events = await renderSection();
    await events.type(screen.getByLabelText("Category for biedronka warszawa"), "Hom");

    pickerRenders.clear();
    await events.click(screen.getByRole("option", { name: "Home" }));
    await waitFor(() => expect(budgetApi.getBudgetRules).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByLabelText("Category for biedronka warszawa")).toBeInTheDocument());
    expect([...pickerRenders.keys()].filter((name) => !name.startsWith("Category for biedronka"))).toEqual([]);
  });
});
