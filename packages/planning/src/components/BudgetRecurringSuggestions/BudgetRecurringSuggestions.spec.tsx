import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import type { BudgetAccount, BudgetCategoryTree, BudgetTransaction } from "../../api/budget";
import { findRecurringSuggestions } from "../../utils/recurringSuggestions";
import { BudgetRecurringSuggestions, type BudgetRecurringSuggestionsProps } from "./BudgetRecurringSuggestions";

const i18n = createTestI18n({ en: { planning: en } });

const accounts: BudgetAccount[] = [{ id: "main", name: "mBank", defaultCurrency: "PLN", hidden: false, shared: false, ownerId: "me", members: [], createdAt: 1 }];
const categories: BudgetCategoryTree = {
  expense: [{ id: "home", name: "Home", icon: "house", color: 2, subcategories: [{ id: "internet", name: "Internet" }] }],
  income: [],
};

const tx = (id: string, date: string, amount: number): BudgetTransaction => ({
  id,
  accountId: "main",
  date,
  type: "expense",
  amount,
  currency: "PLN",
  amountMain: amount,
  rate: 1,
  rateDate: date,
  rateOverridden: false,
  payee: "Orange",
  description: `Invoice ${id}`,
  categoryId: "internet",
  confirmed: true,
  excluded: false,
});

const suggestions = findRecurringSuggestions({
  transactions: [tx("jan", "2026-01-10", 6000), tx("feb", "2026-02-12", 6500), tx("mar", "2026-03-10", 6000)],
  accounts,
  recurring: [],
  dismissedKeys: [],
});

const renderSuggestions = (props: Partial<BudgetRecurringSuggestionsProps> = {}) =>
  renderWithProviders(
    <BudgetRecurringSuggestions suggestions={suggestions} categories={categories} accounts={accounts} {...props} />,
    { i18nInstance: i18n },
  );

describe("BudgetRecurringSuggestions", () => {
  it("lists the suggestions with a count badge, evidence, guessed rule and approximate amount", () => {
    renderSuggestions();

    const section = screen.getByRole("region", { name: "Suggestions" });
    expect(within(section).getByText("1")).toBeInTheDocument();
    expect(within(section).getByText("Orange")).toBeInTheDocument();
    expect(within(section).getByText("Invoice mar")).toBeInTheDocument();
    expect(within(section).getByText(/^Found in the last 12 months/)).toBeInTheDocument();
    expect(within(section).getByText(/^3× since/)).toBeInTheDocument();
    expect(within(section).getByText("Every month on day 10")).toBeInTheDocument();
    expect(within(section).getByText(/^≈ /)).toBeInTheDocument();
  });

  it("expands a row to the transactions behind it, with the day shift, and collapses it again", async () => {
    const user = userEvent.setup();
    renderSuggestions();

    const row = screen.getByRole("button", { expanded: false });
    await user.click(row);
    expect(screen.getByText("Invoice feb")).toBeInTheDocument();
    expect(screen.getByText("2 days late")).toBeInTheDocument();
    expect(
      screen.getByText("3 transactions on mBank to the same payee, about a month apart · amounts within ±15% of the median"),
    ).toBeInTheDocument();
    expect(screen.getByText("Invoice jan")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { expanded: true }));
    expect(screen.queryByText("Invoice feb")).not.toBeInTheDocument();
  });

  it("shows the actions disabled until they are wired", () => {
    renderSuggestions();

    for (const button of screen.getAllByRole("button", { name: /^(Add as recurring|Remove the suggestion): / })) {
      expect(button).toBeDisabled();
    }
  });

  it("shows placeholders while the history loads", () => {
    renderSuggestions({ suggestions: null });

    expect(screen.getByRole("region", { name: "Suggestions" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Looking through the last 12 months…")).toBeInTheDocument();
    expect(screen.queryByText("Orange")).not.toBeInTheDocument();
  });

  it("is hidden when there are no suggestions", () => {
    renderSuggestions({ suggestions: [] });

    expect(screen.queryByRole("region", { name: "Suggestions" })).not.toBeInTheDocument();
  });
});
