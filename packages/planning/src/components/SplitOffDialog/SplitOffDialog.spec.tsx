import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import type { BudgetCategoryTree, BudgetSplitOff, BudgetTransaction, UnlockedBudget } from "../../api/budget";
import { BudgetProvider, useBudgetSession } from "../../context/BudgetContext";
import { SplitOffDialog } from "./SplitOffDialog";

let budget: UnlockedBudget;
beforeAll(async () => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  budget = { uid: "user-1", keyId: "key-1", userKey };
});

const categories: BudgetCategoryTree = {
  expense: [
    {
      id: "bills",
      name: "Bills",
      icon: "house",
      color: 1,
      subcategories: [
        { id: "ai", name: "AI" },
        { id: "phone", name: "Phone" },
      ],
    },
  ],
  income: [],
};
const transaction: BudgetTransaction = {
  id: "buy",
  accountId: "main",
  date: "2026-11-17",
  type: "expense",
  amount: 4699,
  currency: "PLN",
  amountMain: 4699,
  rate: 1,
  rateDate: "2026-11-17",
  rateOverridden: false,
  payee: "Google",
  description: "",
  categoryId: "ai",
  confirmed: true,
  excluded: false,
};

const Unlocked = ({ children }: { children: ReactNode }) => {
  const { budget: unlocked, setBudget } = useBudgetSession();
  useEffect(() => setBudget(budget), [setBudget]);
  return unlocked ? children : null;
};

const renderDialog = (splitOff?: BudgetSplitOff) => {
  const onSave = vi.fn();
  renderWithProviders(
    <BudgetProvider>
      <Unlocked>
        <SplitOffDialog
          open
          onOpenChange={vi.fn()}
          transaction={transaction}
          splitOff={splitOff}
          categories={categories}
          onSave={onSave}
        />
      </Unlocked>
    </BudgetProvider>,
    { i18nInstance: createTestI18n({ en: { planning: en } }), user: createMockUser({ uid: "user-1" }) },
  );
  return { onSave };
};

describe("SplitOffDialog", () => {
  it("starts a new part in the transaction's category", async () => {
    const user = userEvent.setup();
    const { onSave } = renderDialog();

    expect(await screen.findByText("Bills / AI")).toBeInTheDocument();
    await user.type(screen.getByRole("spinbutton"), "24");
    await user.click(screen.getByRole("button", { name: en.budget.splitOff.save }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ amount: 2400, categoryId: "ai", note: "" }));
  });

  it("keeps an edited part's own category, also none", async () => {
    renderDialog({ id: "part", amount: 2400, categoryId: null, note: "", excluded: false });

    expect(await screen.findByText("Choose a category")).toBeInTheDocument();
  });
});
