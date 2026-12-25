import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { useLocation } from "react-router";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import * as budgetApi from "../../api/budget";
import type { BudgetReceivedInvitation, UnlockedBudget } from "../../api/budget";
import { useBudgetSession } from "../../context/BudgetContext";
import { BudgetInvitationsBanner } from "./BudgetInvitationsBanner";

vi.mock("../../api/budget", () => ({
  MAX_BUDGET_ACCOUNT_MEMBERS: 6,
  getLockedBudget: vi.fn(),
  getBudgetProfile: vi.fn(),
  getBudgetInvitations: vi.fn(),
  acceptBudgetInvitation: vi.fn(),
  rejectBudgetInvitation: vi.fn(),
}));

const i18n = createTestI18n({ en: { planning: en } });

let budget: UnlockedBudget;
beforeAll(async () => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  budget = { uid: "user-1", keyId: "key-1", userKey };
});

const invitation: BudgetReceivedInvitation = {
  accountId: "acc-1",
  name: "Household",
  defaultCurrency: "PLN",
  mainCurrency: "PLN",
  inviter: { uid: "tomek", username: "Tomek" },
  members: [
    { uid: "tomek", username: "Tomek" },
    { uid: "ania", username: "Ania" },
  ],
  createdAt: 1,
};

// Stands in for the Budget gate: the banner renders once the budget is unlocked
const Unlocked = ({ children }: { children: ReactNode }) => {
  const { budget: unlocked, setBudget } = useBudgetSession();
  useEffect(() => setBudget(budget), [setBudget]);
  return unlocked ? children : null;
};

const openInvitation = async (mainCurrency: string) => {
  vi.mocked(budgetApi.getBudgetProfile).mockResolvedValue({ mainCurrency, mainAccountId: "main", fileAccountMappings: {} });
  vi.mocked(budgetApi.getBudgetInvitations).mockResolvedValue([invitation]);
  renderWithProviders(
    <Unlocked>
      <BudgetInvitationsBanner />
    </Unlocked>,
    { i18nInstance: i18n, user: createMockUser({ uid: "user-1" }) },
  );
  const events = userEvent.setup();
  expect(await screen.findByText("Received · 1")).toBeInTheDocument();
  expect(screen.getByText(/^from Tomek · /)).toBeInTheDocument();
  await events.click(screen.getByRole("button", { name: "invitations.review" }));
  return { events, dialog: await screen.findByRole("dialog") };
};

const Search = () => <output>{useLocation().search}</output>;

describe("BudgetInvitationsBanner", () => {
  afterEach(() => vi.clearAllMocks());

  it("opens the terms at once when the address names the invitation, and forgets it once they are closed", async () => {
    vi.mocked(budgetApi.getBudgetProfile).mockResolvedValue({ mainCurrency: "PLN", mainAccountId: "main", fileAccountMappings: {} });
    vi.mocked(budgetApi.getBudgetInvitations).mockResolvedValue([{ ...invitation, accountId: "acc-0", name: "Other" }, invitation]);
    renderWithProviders(
      <Unlocked>
        <BudgetInvitationsBanner />
        <Search />
      </Unlocked>,
      { i18nInstance: i18n, user: createMockUser({ uid: "user-1" }), initialEntries: ["/planning/budget/settings?invitation=acc-1&x=1"] },
    );

    expect(within(await screen.findByRole("dialog")).getByText("Household")).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("?x=1")).toBeInTheDocument();
  });

  it("opens the invitation with the account, its currency, the inviter, the members and the history note", async () => {
    const { events, dialog } = await openInvitation("PLN");

    expect(within(dialog).getByText("Household")).toBeInTheDocument();
    expect(within(dialog).getByText(/^PLN · /)).toBeInTheDocument();
    expect(within(dialog).getByText("Members now · 2 of 6")).toBeInTheDocument();
    expect(within(dialog).getByText("Account owner")).toBeInTheDocument();
    expect(within(dialog).getByText("Co-owner")).toBeInTheDocument();
    expect(within(dialog).getByText(/including its whole history/)).toBeInTheDocument();

    await events.click(within(dialog).getByRole("button", { name: "Accept" }));
    expect(budgetApi.acceptBudgetInvitation).toHaveBeenCalledWith(budget, "acc-1");
  });

  it("blocks Accept with an explanation when the main currencies differ; Reject still works", async () => {
    const { events, dialog } = await openInvitation("EUR");

    expect(within(dialog).getByText("You can't accept this invitation.")).toBeInTheDocument();
    expect(within(dialog).getByText(/use PLN as their main currency and yours is EUR/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Accept" })).toBeDisabled();

    await events.click(within(dialog).getByRole("button", { name: "Reject" }));
    expect(budgetApi.rejectBudgetInvitation).toHaveBeenCalledWith(budget, "acc-1");
    expect(budgetApi.acceptBudgetInvitation).not.toHaveBeenCalled();
  });
});
