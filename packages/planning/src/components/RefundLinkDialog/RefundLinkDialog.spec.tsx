import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import * as budgetApi from "../../api/budget";
import type { BudgetAccount, BudgetSplitOff, BudgetTransaction, UnlockedBudget } from "../../api/budget";
import { BudgetProvider, useBudgetSession } from "../../context/BudgetContext";
import { RefundLinkDialog } from "./RefundLinkDialog";

let budget: UnlockedBudget;
beforeAll(async () => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  budget = { uid: "user-1", keyId: "key-1", userKey };
});

vi.mock("../../api/budget", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/budget")>()),
  getBudgetTransactions: vi.fn(),
  linkBudgetRefund: vi.fn(),
}));

const accounts: BudgetAccount[] = [
  { id: "main", name: "mBank", defaultCurrency: "PLN", hidden: false, shared: false, ownerId: "me", members: [], createdAt: 1 },
];
const tx = (overrides: Partial<BudgetTransaction>): BudgetTransaction => ({
  id: "t",
  accountId: "main",
  date: "2026-11-17",
  type: "income",
  amount: 1000,
  currency: "PLN",
  amountMain: 1000,
  rate: 1,
  rateDate: "2026-11-17",
  rateOverridden: false,
  payee: "Friend",
  description: "",
  categoryId: null,
  confirmed: true,
  excluded: false,
  ...overrides,
});

const Unlocked = ({ children }: { children: ReactNode }) => {
  const { budget: unlocked, setBudget } = useBudgetSession();
  useEffect(() => setBudget(budget), [setBudget]);
  return unlocked ? children : null;
};

const renderDialog = (purchase: BudgetTransaction, splitOff: BudgetSplitOff) =>
  renderWithProviders(
    <BudgetProvider>
      <Unlocked>
        <RefundLinkDialog open onOpenChange={vi.fn()} purchase={purchase} splitOff={splitOff} accounts={accounts} />
      </Unlocked>
    </BudgetProvider>,
    { i18nInstance: createTestI18n({ en: { planning: en } }), user: createMockUser({ uid: "user-1" }) },
  );

describe("RefundLinkDialog", () => {
  it("offers first, and links, a share paid the day before that equals the whole split-off", async () => {
    const part = { id: "part", amount: 2400, categoryId: null, note: "AI", excluded: false };
    const purchase = tx({ id: "buy", type: "expense", payee: "Google GOOGLE*ONE", amount: 4699, amountMain: 4699, splitOffs: [part] });
    const share = tx({ id: "share", date: "2026-11-16", payee: "Anna Nowak", description: "Google", amount: 2400, amountMain: 2400 });
    vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue([
      purchase,
      tx({ id: "yt", date: "2026-11-20", payee: "Jan Kowalski", description: "YT premium" }),
      share,
    ]);
    vi.mocked(budgetApi.linkBudgetRefund).mockResolvedValue();
    const user = userEvent.setup();
    renderDialog(purchase, part);

    const dialog = await screen.findByRole("dialog", { name: "Link a refund" });
    const radios = await within(dialog).findAllByRole("radio");
    expect(radios).toHaveLength(2);
    expect(radios[0]).toHaveAccessibleName(/^Anna Nowak/);
    expect(budgetApi.getBudgetTransactions).toHaveBeenCalledWith(budget, { from: "2026-10", to: "2027-05" });

    await user.click(radios[0]);
    await user.click(within(dialog).getByRole("button", { name: "Link refund" }));

    await waitFor(() =>
      expect(budgetApi.linkBudgetRefund).toHaveBeenCalledWith(budget, {
        purchase,
        splitOffId: "part",
        refund: share,
        amount: 2400,
      }),
    );
  });

  it("offers an income already split for what is left of it", async () => {
    const part = { id: "part", amount: 150000, categoryId: null, note: "", excluded: false };
    const purchase = tx({ id: "buy", type: "expense", payee: "Terg", amount: 189998, amountMain: 189998, splitOffs: [part] });
    const income = tx({
      id: "income",
      date: "2026-11-13",
      payee: "Own transfer",
      description: "Handlebar and 5000",
      amount: 650000,
      amountMain: 650000,
      splitOffs: [{ id: "deposit", amount: 500000, categoryId: null, note: "", excluded: true }],
    });
    vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue([purchase, income]);
    vi.mocked(budgetApi.linkBudgetRefund).mockResolvedValue();
    const user = userEvent.setup();
    renderDialog(purchase, part);

    const dialog = await screen.findByRole("dialog", { name: "Link a refund" });
    await user.type(await within(dialog).findByRole("spinbutton", { name: "Amount from" }), "1500");
    await user.type(within(dialog).getByRole("spinbutton", { name: "Amount to" }), "1500");
    await user.click(within(dialog).getByRole("radio", { name: /^Own transfer.*PLN\s1,500\.00$/ }));
    await user.click(within(dialog).getByRole("button", { name: "Link refund" }));

    await waitFor(() =>
      expect(budgetApi.linkBudgetRefund).toHaveBeenCalledWith(budget, expect.objectContaining({ refund: income, amount: 150000 })),
    );
  });
});
