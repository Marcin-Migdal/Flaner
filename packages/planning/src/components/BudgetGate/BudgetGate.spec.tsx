import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Link, Outlet, Route, Routes, useLocation } from "react-router";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import * as budgetApi from "../../api/budget";
import type { CreateBudgetInput, LockedBudget, UnlockedBudget } from "../../api/budget";
import { lockBudget, useBudgetSession } from "../../context/BudgetContext";
import { useCreateBudgetMutation } from "../../hooks/api/mutation";
import { budgetKeys } from "../../hooks/api/queryKeys";
import { BudgetGate } from "./BudgetGate";

import * as budgetDevice from "../../utils/budgetDevice";

vi.mock("../../api/budget", () => ({
  getLockedBudget: vi.fn(),
  unlockWithPassphrase: vi.fn(),
  createBudget: vi.fn(),
  openBudget: vi.fn(),
  getBudgetAccounts: vi.fn().mockResolvedValue([]),
  getBudgetRecurring: vi.fn().mockResolvedValue({ recurring: [], dismissedKeys: {}, sources: {} }),
  syncSharedRecurring: vi.fn().mockResolvedValue(null),
}));
// The wizard has its own specs; here only what the gate does once it ends
vi.mock("../BudgetOnboarding", () => ({
  BudgetOnboarding: ({ onComplete }: { onComplete: (budget: UnlockedBudget) => void }) => {
    const { mutateAsync } = useCreateBudgetMutation();
    return (
      <>
        <h1>Set up your Budget</h1>
        <button onClick={async () => onComplete(await mutateAsync(onboardingInput))}>test-finish-setup</button>
      </>
    );
  },
}));
vi.mock("../../utils/budgetDevice", () => ({
  getRememberedBudget: vi.fn(),
  forgetBudget: vi.fn().mockResolvedValue(undefined),
}));

beforeEach(async () => {
  // The session outlives a render: every test starts locked
  await lockBudget();
  vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(null);
  vi.mocked(budgetApi.openBudget).mockImplementation(async (_locked, budget) => budget);
});

const i18n = createTestI18n({ en: { planning: en } });
const alice = createMockUser({ uid: "alice" });
const bob = createMockUser({ uid: "bob" });

const locked: LockedBudget = {
  uid: "alice",
  keyId: "key-1",
  salt: new Uint8Array(16),
  iterations: 600000,
  passphraseWrappedKey: new Uint8Array(60),
  recoveryWrappedKey: new Uint8Array(60),
};

let unlocked: UnlockedBudget;
beforeAll(async () => {
  unlocked = {
    uid: "alice",
    keyId: "key-1",
    userKey: await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]),
  };
});

// Stands in for an unlock elsewhere (e.g. onboarding finished in this session)
const UnlockProbe = () => {
  const { setBudget } = useBudgetSession();
  return <button onClick={() => setBudget(unlocked)}>test-unlock</button>;
};

const onboardingInput: CreateBudgetInput = {
  passphrase: "purple tractor sings loudly",
  recoveryKey: "ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345-6789",
  mainCurrency: "PLN",
  mainAccount: { name: "Cash", currency: "PLN" },
  categories: { expense: [], income: [] },
};

// Stands in for the last onboarding step: the same mutation, then the budget kept in the session
const OnboardingProbe = () => {
  const { setBudget } = useBudgetSession();
  const { mutateAsync } = useCreateBudgetMutation();
  return <button onClick={async () => setBudget(await mutateAsync(onboardingInput))}>test-onboard</button>;
};

const ui = (
  <>
    <UnlockProbe />
    <OnboardingProbe />
    <Link to="/shopping">test-leave</Link>
    <Link to="/planning/budget">test-return</Link>
    <Routes>
      <Route path="/shopping" element={<p>Another app</p>} />
      <Route
        path="/planning/budget"
        element={
          <BudgetGate>
            <p>Budget page</p>
          </BudgetGate>
        }
      />
    </Routes>
  </>
);

const renderGate = (entry = "/planning/budget") =>
  renderWithProviders(ui, { user: alice, i18nInstance: i18n, initialEntries: [entry] });

describe("BudgetGate", () => {
  it("shows onboarding instead of the page for a user without budget keys", async () => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(null);
    renderGate();

    expect(await screen.findByRole("heading", { name: "Set up your Budget" })).toBeInTheDocument();
    expect(screen.queryByText("Budget page")).not.toBeInTheDocument();
  });

  it("asks to unlock when the keys exist but this session has none", async () => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(locked);
    renderGate();

    expect(await screen.findByRole("heading", { name: "Unlock your Budget" })).toBeInTheDocument();
    expect(screen.queryByText("Budget page")).not.toBeInTheDocument();
  });

  it("shows the page once unlocked, and locks again for another user", async () => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(locked);
    const events = userEvent.setup();
    const { rerender, setUser } = renderGate();

    await events.click(screen.getByRole("button", { name: "test-unlock" }));
    expect(screen.getByText("Budget page")).toBeInTheDocument();

    setUser(bob);
    rerender(ui);
    expect(await screen.findByRole("heading", { name: "Unlock your Budget" })).toBeInTheDocument();
    expect(screen.queryByText("Budget page")).not.toBeInTheDocument();
  });

  it("opens the page without a prompt on a remembered device, with the private key added", async () => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(locked);
    vi.mocked(budgetDevice.getRememberedBudget).mockResolvedValue(unlocked);
    renderGate();

    expect(await screen.findByText("Budget page")).toBeInTheDocument();
    expect(budgetDevice.getRememberedBudget).toHaveBeenCalledWith(locked);
    expect(budgetApi.openBudget).toHaveBeenCalledWith(locked, unlocked);
    expect(screen.queryByRole("heading", { name: "Unlock your Budget" })).not.toBeInTheDocument();
  });

  it("stays unlocked while the user visits another app, and runs the recurring sync once", async () => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(locked);
    const events = userEvent.setup();
    renderGate();
    await screen.findByRole("heading", { name: "Unlock your Budget" });
    expect(budgetApi.syncSharedRecurring).not.toHaveBeenCalled();
    await events.click(screen.getByRole("button", { name: "test-unlock" }));
    await waitFor(() => expect(budgetApi.syncSharedRecurring).toHaveBeenCalledTimes(1));

    await events.click(screen.getByRole("link", { name: "test-leave" }));
    expect(screen.getByText("Another app")).toBeInTheDocument();
    await events.click(screen.getByRole("link", { name: "test-return" }));

    expect(await screen.findByText("Budget page")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Unlock your Budget" })).not.toBeInTheDocument();
    expect(budgetApi.syncSharedRecurring).toHaveBeenCalledTimes(1);
  });

  it("starts the recurring sync on entering the Budget, not on an unlock outside it", async () => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(locked);
    const events = userEvent.setup();
    renderGate("/shopping");
    await events.click(screen.getByRole("button", { name: "test-unlock" }));
    expect(budgetApi.syncSharedRecurring).not.toHaveBeenCalled();

    await events.click(screen.getByRole("link", { name: "test-return" }));

    expect(await screen.findByText("Budget page")).toBeInTheDocument();
    await waitFor(() => expect(budgetApi.syncSharedRecurring).toHaveBeenCalledTimes(1));
  });

  it("stays locked when the budget is locked while a remembered device is still opening it", async () => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(locked);
    let finishReading = (_: UnlockedBudget) => {};
    vi.mocked(budgetDevice.getRememberedBudget).mockReturnValueOnce(
      new Promise((resolve) => {
        finishReading = resolve;
      }),
    );
    renderGate();
    await waitFor(() => expect(budgetDevice.getRememberedBudget).toHaveBeenCalled());

    await act(lockBudget);
    await act(async () => finishReading(unlocked));

    expect(await screen.findByRole("heading", { name: "Unlock your Budget" })).toBeInTheDocument();
    expect(screen.queryByText("Budget page")).not.toBeInTheDocument();
  });

  it("stays locked when the budget is locked while the typed passphrase is still being checked", async () => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(locked);
    let finishChecking = (_: UnlockedBudget) => {};
    vi.mocked(budgetApi.unlockWithPassphrase).mockReturnValueOnce(
      new Promise((resolve) => {
        finishChecking = resolve;
      }),
    );
    const events = userEvent.setup();
    renderGate();
    await events.type(await screen.findByLabelText("Budget passphrase"), "purple tractor sings loudly");
    await events.click(screen.getByRole("button", { name: "Unlock" }));

    await act(lockBudget);
    await act(async () => finishChecking(unlocked));

    expect(await screen.findByRole("heading", { name: "Unlock your Budget" })).toBeInTheDocument();
    expect(screen.queryByText("Budget page")).not.toBeInTheDocument();
  });

  it("asks to unlock again when the stored key changed (budget reset on another device)", async () => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue({ ...locked, keyId: "key-2" });
    const events = userEvent.setup();
    renderGate();

    await screen.findByRole("heading", { name: "Unlock your Budget" });
    await events.click(screen.getByRole("button", { name: "test-unlock" }));

    expect(await screen.findByRole("heading", { name: "Unlock your Budget" })).toBeInTheDocument();
    expect(screen.queryByText("Budget page")).not.toBeInTheDocument();
  });

  it("shows onboarding once the stored keys are gone (budget reset on another device, not set up again)", async () => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(locked);
    const events = userEvent.setup();
    const { queryClient } = renderGate();

    await screen.findByRole("heading", { name: "Unlock your Budget" });
    await events.click(screen.getByRole("button", { name: "test-unlock" }));
    expect(screen.getByText("Budget page")).toBeInTheDocument();

    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(null);
    await queryClient.refetchQueries({ queryKey: budgetKeys.locked("alice") });

    expect(await screen.findByRole("heading", { name: "Set up your Budget" })).toBeInTheDocument();
    expect(screen.queryByText("Budget page")).not.toBeInTheDocument();
  });

  it("opens the page right after onboarding in this tab, without an unlock prompt", async () => {
    // The fetch before onboarding found no keys; nothing refetches them afterwards
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(null);
    vi.mocked(budgetApi.createBudget).mockResolvedValue({ ...unlocked, locked });
    const events = userEvent.setup();
    const { queryClient } = renderGate();

    await screen.findByRole("heading", { name: "Set up your Budget" });
    await events.click(screen.getByRole("button", { name: "test-onboard" }));

    expect(await screen.findByText("Budget page")).toBeInTheDocument();
    expect(queryClient.getQueryData(budgetKeys.locked("alice"))).toEqual(locked);
    expect(budgetDevice.getRememberedBudget).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "Unlock your Budget" })).not.toBeInTheDocument();
  });

  it("keeps the new budget when a read of the keys from before onboarding finishes after it", async () => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(null);
    vi.mocked(budgetApi.createBudget).mockResolvedValue({ ...unlocked, locked });
    const events = userEvent.setup();
    const { queryClient } = renderGate();
    await screen.findByRole("heading", { name: "Set up your Budget" });

    // e.g. a focus refetch that started before the keys were written and still answers "no keys"
    let finishStaleRead = (_: null) => {};
    vi.mocked(budgetApi.getLockedBudget).mockReturnValueOnce(
      new Promise((resolve) => {
        finishStaleRead = resolve;
      }),
    );
    void queryClient.refetchQueries({ queryKey: budgetKeys.locked("alice") });
    await events.click(screen.getByRole("button", { name: "test-onboard" }));
    finishStaleRead(null);

    expect(await screen.findByText("Budget page")).toBeInTheDocument();
    await waitFor(() => expect(queryClient.getQueryData(budgetKeys.locked("alice"))).toEqual(locked));
    expect(screen.queryByRole("heading", { name: "Set up your Budget" })).not.toBeInTheDocument();
  });

  it.each([
    ["/planning/budget/summary", "/planning/budget/transactions"],
    // The address that opens the add form survives the first setup
    ["/planning/budget/transactions?add=1", "/planning/budget/transactions?add=1"],
  ])("opens Transactions after the first setup on %s", async (entry, expected) => {
    vi.mocked(budgetApi.getLockedBudget).mockResolvedValue(null);
    vi.mocked(budgetApi.createBudget).mockResolvedValue({ ...unlocked, locked });
    const Address = () => {
      const { pathname, search } = useLocation();
      return <p>{pathname + search}</p>;
    };
    const events = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route
          path="/planning/budget"
          element={
            <BudgetGate>
              <Outlet />
            </BudgetGate>
          }
        >
          <Route path="*" element={<Address />} />
        </Route>
      </Routes>,
      { user: alice, i18nInstance: i18n, initialEntries: [entry] },
    );

    await events.click(await screen.findByRole("button", { name: "test-finish-setup" }));

    expect(await screen.findByText(expected)).toBeInTheDocument();
  });
});
