import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { toast } from "@flaner/shared/utils";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import * as budgetApi from "../../api/budget";
import { BudgetWidget } from "./BudgetWidget";

vi.mock("../../api/budget", () => ({ getLockedBudget: vi.fn() }));
vi.mock("../../utils/budgetDevice", () => ({ getRememberedBudget: vi.fn().mockResolvedValue(null) }));
// What the widget shares while it works is covered by the specs of the widgets; here the dialog's code never arrives
vi.mock("../BudgetUnlockDialog", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

it("says when the unlock dialog could not be loaded, and lets the user try again", async () => {
  const failure = vi.spyOn(toast, "failure");
  vi.mocked(budgetApi.getLockedBudget).mockResolvedValue({
    uid: "alice",
    keyId: "key-1",
    salt: new Uint8Array(16),
    iterations: 600000,
    passphraseWrappedKey: new Uint8Array(60),
    recoveryWrappedKey: new Uint8Array(60),
  });
  renderWithProviders(<BudgetWidget meta={{}}>Unlocked</BudgetWidget>, {
    i18nInstance: createTestI18n({ en: { planning: en } }),
    user: createMockUser({ uid: "alice" }),
  });
  await userEvent.click(await screen.findByRole("button", { name: "Unlock" }));

  await waitFor(() => expect(failure).toHaveBeenCalledWith("The form could not be loaded. Try again."));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Unlock" })).toBeEnabled());
});
