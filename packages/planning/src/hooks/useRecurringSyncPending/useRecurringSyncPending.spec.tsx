import { waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@flaner/test-utils";
import { useEffect, type ReactNode } from "react";
import * as budgetApi from "../../api/budget";
import type { UnlockedBudget } from "../../api/budget";
import { BudgetProvider, useBudgetSession } from "../../context/BudgetContext";
import { budgetKeys } from "../api/queryKeys";
import { useRecurringSyncPending } from "./useRecurringSyncPending";

let budget: UnlockedBudget;
beforeAll(async () => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  budget = { uid: "user-1", keyId: "key-1", userKey };
});

vi.mock("../../api/budget", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/budget")>()),
  getBudgetAccounts: vi.fn(),
}));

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

describe("useRecurringSyncPending", () => {
  it("marks the shared accounts only after the sync has run for 300 ms, and clears when it ends", async () => {
    const base = { defaultCurrency: "PLN", hidden: false, ownerId: "user-1", members: [], createdAt: 1 };
    vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue([
      { ...base, id: "main", name: "Main", shared: false },
      { ...base, id: "household", name: "Household", shared: true },
    ]);
    let finish: (value: null) => void = () => undefined;
    const { current, queryClient } = renderUnlocked(useRecurringSyncPending);
    void queryClient.fetchQuery({
      queryKey: budgetKeys.recurringSync("user-1"),
      queryFn: () => new Promise<null>((resolve) => (finish = resolve)),
    });

    await waitFor(() => expect(queryClient.isFetching({ queryKey: budgetKeys.accounts("user-1") })).toBe(0));
    expect(current.value?.size).toBe(0);
    await waitFor(() => expect([...(current.value ?? [])]).toEqual(["household"]));

    finish(null);
    await waitFor(() => expect(current.value?.size).toBe(0));
  });
});
