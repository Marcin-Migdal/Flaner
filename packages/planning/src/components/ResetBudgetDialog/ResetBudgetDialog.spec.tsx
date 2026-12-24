import { screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import * as budgetApi from "../../api/budget";
import type { BudgetAccount, UnlockedBudget } from "../../api/budget";
import { useBudgetSession } from "../../context/BudgetContext";
import * as budgetDevice from "../../utils/budgetDevice";
import { ResetBudgetDialog } from "./ResetBudgetDialog";

vi.mock("../../api/budget", () => ({
  resetBudget: vi.fn(),
  getBudgetAccounts: vi.fn().mockResolvedValue([]),
  countSharedBudgetAccounts: vi.fn().mockResolvedValue(0),
}));
vi.mock("../../utils/budgetDevice", () => ({ forgetBudget: vi.fn().mockResolvedValue(undefined) }));

const i18n = createTestI18n({ en: { planning: en } });

// Unlocks the session (or keeps it locked: `null`), then opens the dialog over it
const Harness = ({ budget, onOpenChange }: { budget: UnlockedBudget | null; onOpenChange: (open: boolean) => void }) => {
  const session = useBudgetSession();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => {
          session.setBudget(budget);
          setOpen(true);
        }}
      >
        test-open
      </button>
      <p data-testid="session">{session.budget ? "unlocked" : "locked"}</p>
      <ResetBudgetDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          onOpenChange(next);
        }}
      />
    </>
  );
};

const renderDialog = async ({ locked = false } = {}) => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const budget = locked ? null : { uid: "user-1", keyId: "key-1", userKey };
  const onOpenChange = vi.fn();
  renderWithProviders(
    <Harness budget={budget} onOpenChange={onOpenChange} />,
    { i18nInstance: i18n, user: createMockUser({ uid: "user-1" }) },
  );
  const events = userEvent.setup();
  await events.click(screen.getByRole("button", { name: "test-open" }));
  return { onOpenChange, events, budget };
};

const account = (id: string, name: string, shared: boolean): BudgetAccount => ({
  id,
  name,
  defaultCurrency: "PLN",
  hidden: false,
  shared,
  ownerId: "user-1",
  members: [],
  createdAt: 1,
});

describe("ResetBudgetDialog", () => {
  it("does nothing until the confirmation word is typed", async () => {
    const { events } = await renderDialog();

    await events.type(screen.getByLabelText("Type RESET to confirm"), "reset");
    await events.click(screen.getByRole("button", { name: "Delete all budget data" }));

    expect(await screen.findByText("Type the word exactly as shown.")).toBeInTheDocument();
    expect(budgetApi.resetBudget).not.toHaveBeenCalled();
  });

  it("deletes the budget, forgets this device and locks the session in every tab", async () => {
    const postMessage = vi.spyOn(BroadcastChannel.prototype, "postMessage");
    vi.mocked(budgetApi.resetBudget).mockResolvedValueOnce();
    const { onOpenChange, events, budget } = await renderDialog();

    await events.type(screen.getByLabelText("Type RESET to confirm"), "RESET");
    await events.click(screen.getByRole("button", { name: "Delete all budget data" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(budgetApi.resetBudget).toHaveBeenCalledWith("user-1", budget);
    expect(budgetDevice.forgetBudget).toHaveBeenCalledWith("user-1");
    expect(screen.getByTestId("session")).toHaveTextContent(/^locked$/);
    expect(postMessage).toHaveBeenCalledWith("lock");
  });

  it("names the shared accounts the user will leave instead of deleting them", async () => {
    vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValueOnce([
      account("a-1", "Private", false),
      account("a-2", "Household", true),
    ]);
    await renderDialog();

    expect(await screen.findByText("Household")).toBeInTheDocument();
    expect(screen.getByText(/You will leave these shared accounts/)).toBeInTheDocument();
    expect(screen.queryByText("Private")).not.toBeInTheDocument();
  });

  it("while locked, counts the shared accounts the user will leave and resets without the keys", async () => {
    vi.mocked(budgetApi.countSharedBudgetAccounts).mockResolvedValueOnce(2);
    vi.mocked(budgetApi.resetBudget).mockResolvedValueOnce();
    const { onOpenChange, events } = await renderDialog({ locked: true });

    expect(await screen.findByText(/You will leave 2 shared accounts/)).toBeInTheDocument();
    await events.type(screen.getByLabelText("Type RESET to confirm"), "RESET");
    await events.click(screen.getByRole("button", { name: "Delete all budget data" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(budgetApi.resetBudget).toHaveBeenCalledWith("user-1", null);
  });

  it("says nothing about shared accounts when there are none", async () => {
    await renderDialog();

    await waitFor(() => expect(budgetApi.getBudgetAccounts).toHaveBeenCalled());
    expect(screen.queryByText(/You will leave these shared accounts/)).not.toBeInTheDocument();
  });
});
