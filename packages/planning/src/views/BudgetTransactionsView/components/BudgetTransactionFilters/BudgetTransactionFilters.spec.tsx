import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import en from "../../../../../public/locales/en/planning.json";
import { DEFAULT_TRANSACTION_FILTERS, type TransactionFilters } from "../../../../utils/transactionFilters";
import { BudgetTransactionFilters } from "./BudgetTransactionFilters";

let mockIsMobile = false;
vi.mock("@flaner/shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@flaner/shared/hooks")>()),
  useIsMobile: () => mockIsMobile,
}));

const i18n = createTestI18n({ en: { planning: en } });

const renderFilters = (filters: Partial<TransactionFilters> = {}) => {
  const onChange = vi.fn();
  renderWithProviders(
    <BudgetTransactionFilters
      filters={{ ...DEFAULT_TRANSACTION_FILTERS, ...filters }}
      onChange={onChange}
      accounts={[]}
      categories={{ expense: [], income: [] }}
      resultCount={3}
    />,
    { i18nInstance: i18n },
  );
  return { onChange, user: userEvent.setup() };
};

describe("BudgetTransactionFilters", () => {
  it("shows every filter in the row on desktop", () => {
    mockIsMobile = false;
    renderFilters();

    expect(screen.getByRole("button", { name: "All categories" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Type: Relevant" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Filters/ })).not.toBeInTheDocument();
  });

  it("keeps the filters in one dialog on the phone, with the number of active ones", async () => {
    mockIsMobile = true;
    const { onChange, user } = renderFilters({ status: "unconfirmed", search: "shop" });

    expect(screen.queryByRole("button", { name: "All categories" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Filters1" }));
    const dialog = screen.getByRole("dialog", { name: "Filters" });

    await user.click(within(dialog).getByRole("tab", { name: "Income" }));
    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_TRANSACTION_FILTERS,
      status: "unconfirmed",
      search: "shop",
      direction: "income",
    });

    // The search stays: its field is outside the dialog
    await user.click(within(dialog).getByRole("button", { name: "Clear filters" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_TRANSACTION_FILTERS, search: "shop" });

    await user.click(within(dialog).getByRole("button", { name: "Show 3 transactions" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
