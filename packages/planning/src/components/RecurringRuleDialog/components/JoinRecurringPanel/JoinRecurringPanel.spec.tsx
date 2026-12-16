import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../../../public/locales/en/planning.json";
import type { BudgetRecurring } from "../../../../api/budget";
import { JoinRecurringPanel, type JoinRecurringPanelProps } from "./JoinRecurringPanel";

const i18n = createTestI18n({ en: { planning: en } });

const recurring = (overrides: Partial<BudgetRecurring>): BudgetRecurring => ({
  id: "netflix",
  accountId: "main",
  type: "expense",
  payee: "Netflix",
  categoryId: "subscriptions",
  amount: 6042,
  currency: "PLN",
  amountMain: 6042,
  rule: { pattern: { frequency: "monthly", interval: 1, day: 18 }, start: "2026-01-18", end: { type: "never" } },
  occurrences: {},
  createdAt: 1,
  ...overrides,
});

const netflix = recurring({});
const savings = recurring({ id: "savings", payee: "Savings", excluded: true });
const candidates = [
  { recurring: netflix, dueDates: ["2026-11-18"] },
  { recurring: savings, dueDates: ["2026-11-20", "2026-11-05"] },
];

const renderPanel = (props: Partial<JoinRecurringPanelProps> = {}) =>
  renderWithProviders(
    <JoinRecurringPanel candidates={candidates} pick={null} onPick={vi.fn()} today="2026-11-19" {...props} />,
    { i18nInstance: i18n },
  );

describe("JoinRecurringPanel (#264)", () => {
  it("lists the candidates with their nearest occurrence and marks an excluded one", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    renderPanel({ onPick });

    expect(screen.getByRole("radio", { name: /Netflix.*Nov 18, 2026 · Overdue/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Savings.*Excluded.*Nov 20, 2026 · Upcoming/ })).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: /Savings/ }));
    expect(onPick).toHaveBeenCalledWith({ recurring: savings, dueDate: "2026-11-20" });
  });

  it("warns that the transaction gets excluded when an excluded recurring transaction is picked", () => {
    renderPanel({ pick: { recurring: savings, dueDate: "2026-11-20" } });

    expect(screen.getByRole("status")).toHaveTextContent("The transaction is excluded too");
    expect(screen.getByRole("radio", { name: /Savings/ })).toBeChecked();
  });
});
