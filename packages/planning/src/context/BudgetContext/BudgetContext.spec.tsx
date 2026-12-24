import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, renderWithProviders } from "@flaner/test-utils";
import { onSignedInUserChange } from "../../api/auth";
import type { UnlockedBudget } from "../../api/budget";
import { budgetKeys } from "../../hooks/api/queryKeys";
import { forgetBudget } from "../../utils/budgetDevice";
import { lockBudget, useBudgetSession, useUnlockedBudget } from "./BudgetContext";

vi.mock("../../utils/budgetDevice", () => ({ forgetBudget: vi.fn().mockResolvedValue(undefined) }));

const alice = createMockUser({ uid: "alice" });

let aliceBudget: UnlockedBudget;

beforeAll(async () => {
  aliceBudget = {
    uid: "alice",
    keyId: "key-1",
    userKey: await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]),
  };
});

// The session outlives a render: every test starts locked
beforeEach(async () => {
  await lockBudget();
  vi.clearAllMocks();
});

const SessionProbe = () => {
  const { budget, setBudget } = useBudgetSession();
  return (
    <>
      <output>{budget ? `unlocked:${budget.uid}` : "locked"}</output>
      <button onClick={() => setBudget(aliceBudget)}>unlock</button>
      <button onClick={() => setBudget(null)}>drop</button>
    </>
  );
};

/** Renders a Budget page and unlocks it, with one decrypted query and the stored keys in the cache. */
const renderUnlocked = async () => {
  const user = userEvent.setup();
  const view = renderWithProviders(<SessionProbe />, { user: alice });
  // Tests drop unused queries at once; the app keeps them (`gcTime`)
  view.queryClient.setDefaultOptions({ queries: { gcTime: Infinity } });
  await user.click(screen.getByRole("button", { name: "unlock" }));
  view.queryClient.setQueryData(budgetKeys.accounts("alice"), ["Cash"]);
  view.queryClient.setQueryData(budgetKeys.locked("alice"), "stored keys");
  return { ...view, user };
};

/** Another open tab: its own copy of the planning modules, connected only through the browser. */
const openOtherTab = async () => {
  vi.resetModules();
  return import("./BudgetContext");
};

const signedInAs = (uid: string | null) => {
  const listener = vi.mocked(onSignedInUserChange).mock.lastCall?.[0];
  if (!listener) throw new Error("Nothing listens to the signed-in user");
  act(() => listener(uid));
};

describe("Budget session", () => {
  it("starts locked and keeps the unlocked budget", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SessionProbe />, { user: alice });
    expect(screen.getByRole("status")).toHaveTextContent("locked");

    await user.click(screen.getByRole("button", { name: "unlock" }));

    expect(screen.getByRole("status")).toHaveTextContent("unlocked:alice");
  });

  it("is shared by separate trees and survives leaving the Budget", async () => {
    const { unmount } = await renderUnlocked();
    unmount();

    renderWithProviders(<SessionProbe />, { user: alice });
    renderWithProviders(<SessionProbe />, { user: alice });

    const [page, widget] = screen.getAllByRole("status");
    expect(page).toHaveTextContent("unlocked:alice");
    expect(widget).toHaveTextContent("unlocked:alice");
  });

  it("useUnlockedBudget fails while the budget is locked", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const Page = () => <>{useUnlockedBudget().uid}</>;

    expect(() => renderWithProviders(<Page />, { user: alice })).toThrow(/Budget gate/);
  });

  it("Lock budget forgets the device and drops the key and the decrypted data, but not the stored keys", async () => {
    const { queryClient } = await renderUnlocked();

    await act(lockBudget);

    expect(screen.getByRole("status")).toHaveTextContent("locked");
    expect(forgetBudget).toHaveBeenCalledWith("alice");
    expect(queryClient.getQueryData(budgetKeys.accounts("alice"))).toBeUndefined();
    expect(queryClient.getQueryData(budgetKeys.locked("alice"))).toBe("stored keys");
  });

  it("Lock budget still locks when the browser blocks storage", async () => {
    vi.mocked(forgetBudget).mockRejectedValueOnce(new Error("blocked"));
    await renderUnlocked();

    await act(lockBudget);

    expect(screen.getByRole("status")).toHaveTextContent("locked");
  });

  it("Lock budget in another tab locks this one, also while it shows another app", async () => {
    const { queryClient, unmount } = await renderUnlocked();
    unmount();

    const otherTab = await openOtherTab();
    await otherTab.lockBudget();

    await waitFor(() => expect(queryClient.getQueryData(budgetKeys.accounts("alice"))).toBeUndefined());
    // The other tab may have reset the budget: the stored keys are read again
    expect(queryClient.getQueryState(budgetKeys.locked("alice"))?.isInvalidated).toBe(true);
    renderWithProviders(<SessionProbe />, { user: alice });
    expect(screen.getByRole("status")).toHaveTextContent("locked");
  });

  it("Lock budget drops what finished mutations keep (passphrases, keys)", async () => {
    const { queryClient } = await renderUnlocked();
    const mutations = queryClient.getMutationCache();
    await mutations.build(queryClient, { mutationFn: async (passphrase: string) => passphrase, gcTime: Infinity }).execute("secret");
    expect(mutations.getAll()).toHaveLength(1);

    await act(lockBudget);

    expect(mutations.getAll()).toHaveLength(0);
  });

  it("never sends the key or budget data to other tabs", async () => {
    const postMessage = vi.spyOn(BroadcastChannel.prototype, "postMessage");
    await renderUnlocked();
    await act(lockBudget);

    expect(postMessage.mock.calls).toEqual([["lock"]]);
  });

  it.each([
    ["signs out", null],
    ["changes", "bob"],
  ])("is dropped with its decrypted data when the user %s outside the Budget", async (_, uid) => {
    const { queryClient, unmount } = await renderUnlocked();
    signedInAs("alice");
    expect(screen.getByRole("status")).toHaveTextContent("unlocked:alice");
    unmount();

    signedInAs(uid);

    expect(queryClient.getQueryData(budgetKeys.accounts("alice"))).toBeUndefined();
    renderWithProviders(<SessionProbe />, { user: alice });
    expect(screen.getByRole("status")).toHaveTextContent("locked");
  });

  it("keeps decrypted data that arrives after the lock out of the cache, until the next unlock", async () => {
    const { queryClient, user } = await renderUnlocked();
    await user.click(screen.getByRole("button", { name: "drop" }));

    // A read or a write that was still running when the budget was locked
    queryClient.setQueryData(budgetKeys.categories("alice"), ["Food"]);
    queryClient.setQueryData(budgetKeys.sharedAccountCount("alice"), 2);
    expect(queryClient.getQueryData(budgetKeys.categories("alice"))).toBeUndefined();
    expect(queryClient.getQueryData(budgetKeys.sharedAccountCount("alice"))).toBe(2);

    await user.click(screen.getByRole("button", { name: "unlock" }));
    queryClient.setQueryData(budgetKeys.categories("alice"), ["Food"]);
    expect(queryClient.getQueryData(budgetKeys.categories("alice"))).toEqual(["Food"]);
  });
});
