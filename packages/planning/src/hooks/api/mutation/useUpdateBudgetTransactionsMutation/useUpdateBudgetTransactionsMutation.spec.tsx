import { act, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, renderWithProviders } from "@flaner/test-utils";
import { useEffect, type ReactNode } from "react";
import * as budgetApi from "../../../../api/budget";
import type { BudgetTransaction, UnlockedBudget } from "../../../../api/budget";
import { BudgetProvider, useBudgetSession } from "../../../../context/BudgetContext";
import { budgetKeys } from "../../queryKeys";
import { useUpdateBudgetTransactionsMutation } from "./useUpdateBudgetTransactionsMutation";

vi.mock("../../../../api/budget", () => ({ updateBudgetTransactions: vi.fn() }));

let budget: UnlockedBudget;
beforeAll(async () => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  budget = { uid: "user-1", keyId: "key-1", userKey };
});

// Behind an unlocked Budget, as the Budget gate renders it
const Unlocked = ({ children }: { children: ReactNode }) => {
  const { budget: unlocked, setBudget } = useBudgetSession();
  useEffect(() => setBudget(budget), [setBudget]);
  return unlocked ? children : null;
};

const user = createMockUser({ uid: "user-1" });

const tx = (overrides: Partial<BudgetTransaction>): BudgetTransaction => ({
  id: "t",
  accountId: "main",
  date: "2026-11-10",
  type: "expense",
  amount: 1250,
  currency: "PLN",
  amountMain: 1250,
  rate: 1,
  rateDate: "2026-11-10",
  rateOverridden: false,
  payee: "Biedronka",
  description: "",
  categoryId: "groceries",
  confirmed: true,
  excluded: false,
  ...overrides,
});

const monthKey = budgetKeys.transactions("user-1", "2026-11");
const rangeKey = budgetKeys.transactionsRange("user-1", "2026-10", "2026-11");
const edited = tx({ id: "a" });
const other = tx({ id: "b", payee: "Lidl" });

type Mutation = ReturnType<typeof useUpdateBudgetTransactionsMutation>;

const Probe = ({ report }: { report: (mutation: Mutation) => void }) => {
  report(useUpdateBudgetTransactionsMutation());
  return null;
};

const setup = async () => {
  let latest: Mutation | undefined;
  const { queryClient } = renderWithProviders(
    <BudgetProvider>
      <Unlocked>
        <Probe report={(mutation) => (latest = mutation)} />
      </Unlocked>
    </BudgetProvider>,
    { user },
  );
  // Cached without a list on screen
  queryClient.setQueryDefaults(budgetKeys.allTransactions("user-1"), { gcTime: Infinity });
  queryClient.setQueryData(monthKey, [edited, other]);
  queryClient.setQueryData(rangeKey, [other]);
  await waitFor(() => expect(latest).toBeDefined());
  const result = {
    get current(): Mutation {
      if (!latest) throw new Error("not rendered");
      return latest;
    },
  };
  return { result, queryClient };
};

describe("useUpdateBudgetTransactionsMutation", () => {
  // A write still on its way
  let finishWrite: (saved: BudgetTransaction[]) => void = () => undefined;
  beforeEach(() => {
    vi.mocked(budgetApi.updateBudgetTransactions).mockReset();
    vi.mocked(budgetApi.updateBudgetTransactions).mockReturnValue(
      new Promise((resolve) => {
        finishWrite = resolve;
      }),
    );
  });
  afterEach(() => finishWrite([]));

  it("shows a picked category at once and keeps the untouched transactions and lists as they were", async () => {
    const { result, queryClient } = await setup();
    const range = queryClient.getQueryData(rangeKey);

    act(() => result.current.mutate([{ ref: edited, patch: { categoryId: "fuel", confirmed: true } }]));

    await waitFor(() =>
      expect(queryClient.getQueryData<BudgetTransaction[]>(monthKey)?.[0]).toMatchObject({ id: "a", categoryId: "fuel" }),
    );
    expect(queryClient.getQueryData<BudgetTransaction[]>(monthKey)?.[1]).toBe(other);
    expect(queryClient.getQueryData(rangeKey)).toBe(range);
  });

  it("rolls the change back when the write fails", async () => {
    vi.mocked(budgetApi.updateBudgetTransactions).mockRejectedValue(new Error("offline"));
    const { result, queryClient } = await setup();

    act(() => result.current.mutate([{ ref: edited, patch: { categoryId: "fuel" } }]));

    await waitFor(() => expect(result.current.isError).toBe(true));
    await waitFor(() => expect(queryClient.getQueryData<BudgetTransaction[]>(monthKey)?.[0]).toEqual(edited));
    expect(queryClient.getQueryData<BudgetTransaction[]>(monthKey)?.[1]).toBe(other);
  });

  it("leaves other edits to the refetch", async () => {
    const { result, queryClient } = await setup();
    const month = queryClient.getQueryData(monthKey);

    act(() => result.current.mutate([{ ref: edited, patch: { payee: "Lidl", amount: 990 } }]));

    await waitFor(() => expect(result.current.isPending).toBe(true));
    expect(queryClient.getQueryData(monthKey)).toBe(month);
  });
});
