import { waitFor } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@flaner/test-utils";
import { useEffect, type ReactNode } from "react";
import * as budgetApi from "../../../../api/budget";
import type { BudgetAccount, UnlockedBudget } from "../../../../api/budget";
import { BudgetProvider, useBudgetSession } from "../../../../context/BudgetContext";
import { budgetKeys } from "../../queryKeys";
import { useSyncBudgetRecurringQuery } from "./useSyncBudgetRecurringQuery";

let budget: UnlockedBudget;
beforeAll(async () => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  budget = { uid: "user-1", keyId: "key-1", userKey };
});

vi.mock("../../../../api/budget", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../../api/budget")>()),
  getBudgetAccounts: vi.fn(),
  getBudgetRecurring: vi.fn(),
  getBudgetTransactions: vi.fn(),
  syncSharedRecurring: vi.fn(),
}));

const account = (id: string, shared: boolean): BudgetAccount => ({
  id,
  name: id,
  defaultCurrency: "PLN",
  hidden: false,
  shared,
  ownerId: "user-1",
  members: [],
  createdAt: 1,
});

beforeEach(() => {
  vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue([account("main", false), account("household", true)]);
  vi.mocked(budgetApi.getBudgetRecurring).mockResolvedValue({ recurring: [], dismissedKeys: {}, sources: {} });
  vi.mocked(budgetApi.getBudgetTransactions).mockResolvedValue([]);
});

// The hook behind an unlocked Budget, as the Budget gate renders it
const renderUnlocked = <T,>(useHook: () => T) => {
  const current: { value?: T } = {};
  const Probe = () => {
    current.value = useHook();
    return null;
  };
  const Unlocked = ({ children }: { children: ReactNode }) => {
    const { budget: unlocked, setBudget } = useBudgetSession();
    useEffect(() => setBudget(budget), [setBudget]);
    return unlocked ? children : null;
  };
  const { queryClient } = renderWithProviders(
    <BudgetProvider>
      <Unlocked>
        <Probe />
      </Unlocked>
    </BudgetProvider>,
  );
  return { current, queryClient };
};

describe("useSyncBudgetRecurringQuery", () => {
  it("syncs the shared accounts only, loads months through the per-month cache and refetches what it wrote", async () => {
    vi.mocked(budgetApi.syncSharedRecurring).mockImplementation(async (_, { sharedAccountIds, loadMonth }) => {
      expect(sharedAccountIds).toEqual(["household"]);
      await loadMonth("2026-11");
      await loadMonth("2026-11");
      return { months: ["2026-11"] };
    });
    const { current, queryClient } = renderUnlocked(useSyncBudgetRecurringQuery);
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await waitFor(() => expect(current.value?.isSuccess).toBe(true));

    expect(budgetApi.getBudgetTransactions).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(budgetKeys.transactions("user-1", "2026-11"))).toEqual([]);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: budgetKeys.recurring("user-1") });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: budgetKeys.transactions("user-1", "2026-11") });
  });

  it("swallows a failure (no error state, so no toast) and writes nothing to refetch", async () => {
    vi.mocked(budgetApi.syncSharedRecurring).mockRejectedValue(new Error("offline"));
    const { current } = renderUnlocked(useSyncBudgetRecurringQuery);

    await waitFor(() => expect(current.value?.isSuccess).toBe(true));
    expect(current.value?.data).toBeNull();
  });
});
