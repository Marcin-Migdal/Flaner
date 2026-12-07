import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import * as budgetApi from "../../api/budget";
import type { BudgetAccount, UnlockedBudget } from "../../api/budget";
import { BudgetProvider, useBudgetSession } from "../../context/BudgetContext";
import { LostMainAccountDialog } from "./LostMainAccountDialog";

vi.mock("../../api/budget", () => ({
  getLockedBudget: vi.fn(),
  getBudgetProfile: vi.fn(),
  getBudgetAccounts: vi.fn(),
  setMainBudgetAccount: vi.fn(),
  addBudgetAccount: vi.fn(),
}));

const i18n = createTestI18n({ en: { planning: en } });

let budget: UnlockedBudget;
beforeAll(async () => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  budget = { uid: "user-1", keyId: "key-1", userKey };
});

afterEach(() => vi.clearAllMocks());

const account = (id: string, name: string, overrides: Partial<BudgetAccount> = {}): BudgetAccount => ({
  id,
  name,
  defaultCurrency: "PLN",
  hidden: false,
  shared: false,
  ownerId: "user-1",
  members: [],
  createdAt: 1,
  ...overrides,
});

// Stands in for the Budget gate: the dialog renders once the budget is unlocked
const Unlocked = ({ children }: { children: ReactNode }) => {
  const { budget: unlocked, setBudget } = useBudgetSession();
  useEffect(() => setBudget(budget), [setBudget]);
  return unlocked ? children : null;
};

const render = (mainAccountId: string, accounts: BudgetAccount[]) => {
  vi.mocked(budgetApi.getBudgetProfile).mockResolvedValue({ mainCurrency: "PLN", mainAccountId, fileAccountMappings: {} });
  vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue(accounts);
  renderWithProviders(
    <BudgetProvider>
      <Unlocked>
        <LostMainAccountDialog />
      </Unlocked>
    </BudgetProvider>,
    { i18nInstance: i18n, user: createMockUser({ uid: "user-1" }) },
  );
  return userEvent.setup();
};

describe("LostMainAccountDialog", () => {
  it("stays hidden while the main account is one of the user's accounts", async () => {
    render("main", [account("main", "Wallet")]);

    await waitFor(() => expect(budgetApi.getBudgetAccounts).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks to pick a new main account among the visible ones when the main one was lost", async () => {
    const events = render("left-shared", [account("wallet", "Wallet"), account("old", "Old", { hidden: true })]);

    expect(await screen.findByRole("dialog", { name: en.budget.lostMain.title })).toBeInTheDocument();
    expect(screen.queryByText("Old")).not.toBeInTheDocument();
    await events.click(screen.getByRole("button", { name: "Make Wallet the main account" }));

    expect(budgetApi.setMainBudgetAccount).toHaveBeenCalledWith(budget, "wallet");
  });

  it("creates a new main account when no visible account is left", async () => {
    vi.mocked(budgetApi.addBudgetAccount).mockResolvedValue(account("new", "Cash"));
    const events = render("left-shared", []);

    await events.type(await screen.findByLabelText(en.budget.accounts.form.name), "Cash");
    await events.click(screen.getByRole("button", { name: en.budget.lostMain.create }));

    await waitFor(() => expect(budgetApi.setMainBudgetAccount).toHaveBeenCalledWith(budget, "new"));
    expect(budgetApi.addBudgetAccount).toHaveBeenCalledWith(budget, { name: "Cash", defaultCurrency: "PLN" });
  });
});
