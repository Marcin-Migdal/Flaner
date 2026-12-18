import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../../../public/locales/en/planning.json";
import * as budgetApi from "../../../../api/budget";
import type { BudgetAccount, UnlockedBudget } from "../../../../api/budget";
import { BudgetProvider, useBudgetSession } from "../../../../context/BudgetContext";
import { BudgetAccountsSection } from "./BudgetAccountsSection";

vi.mock("../../../../api/budget", () => ({
  MAX_BUDGET_ACCOUNT_MEMBERS: 6,
  PUBLIC_KEY_CHANGED_ERROR: "planning:errors.budget.publicKeyChanged",
  getBudgetAccountMembers: vi.fn(),
  getBudgetInviteCandidates: vi.fn(),
  getBudgetSafetyCode: vi.fn(),
  inviteToBudgetAccount: vi.fn(),
  cancelBudgetInvitation: vi.fn(),
  leaveBudgetAccount: vi.fn(),
  removeBudgetAccountMember: vi.fn(),
  transferBudgetAccountOwnership: vi.fn(),
  getLockedBudget: vi.fn(),
  getBudgetProfile: vi.fn(),
  getBudgetAccounts: vi.fn(),
  getBudgetAccountsWithTransactions: vi.fn(),
  countBudgetAccountTransactions: vi.fn(),
  addBudgetAccount: vi.fn(),
  updateBudgetAccount: vi.fn(),
  setMainBudgetAccount: vi.fn(),
  setBudgetMainCurrency: vi.fn(),
  deleteBudgetAccount: vi.fn(),
}));

const i18n = createTestI18n({ en: { planning: en } });

let budget: UnlockedBudget;
beforeAll(async () => {
  const userKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  budget = { uid: "user-1", keyId: "key-1", userKey };
});

const account = (id: string, name: string, overrides: Partial<BudgetAccount> = {}): BudgetAccount => ({
  id,
  name,
  defaultCurrency: "PLN",
  hidden: false,
  shared: false,
  ownerId: "user-1",
  members: [],
  createdAt: 1,
  ...overrides,
});

const setUp = ({ withTransactions = [] }: { withTransactions?: string[] } = {}) => {
  vi.mocked(budgetApi.getBudgetProfile).mockResolvedValue({
    mainCurrency: "PLN",
    mainAccountId: "main",
    fileAccountMappings: {},
  });
  vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue([
    account("savings", "Savings", { hidden: true }),
    account("cash", "cash"),
    account("main", "mBank"),
  ]);
  vi.mocked(budgetApi.getBudgetAccountsWithTransactions).mockResolvedValue(withTransactions);
  vi.mocked(budgetApi.countBudgetAccountTransactions).mockResolvedValue(3);
  vi.mocked(budgetApi.addBudgetAccount).mockImplementation(async (_, input) => ({
    id: "new",
    ...input,
    hidden: false,
    shared: false,
    ownerId: "user-1",
    members: [],
    createdAt: 2,
  }));
};

// Stands in for the Budget gate: the section renders once the budget is unlocked
const Unlocked = ({ children }: { children: ReactNode }) => {
  const { budget: unlocked, setBudget } = useBudgetSession();
  useEffect(() => setBudget(budget), [setBudget]);
  return unlocked ? children : null;
};

const renderSection = async () => {
  renderWithProviders(
    <BudgetProvider>
      <Unlocked>
        <BudgetAccountsSection />
      </Unlocked>
    </BudgetProvider>,
    { i18nInstance: i18n, user: createMockUser({ uid: "user-1" }) },
  );
  await screen.findByRole("heading", { name: "Accounts" });
  return userEvent.setup();
};


const openMenu = async (events: ReturnType<typeof userEvent.setup>, name: string) => {
  await events.click(screen.getByRole("button", { name: `Actions for ${name}` }));
  return screen.findByRole("menu");
};

describe("BudgetAccountsSection", () => {
  beforeEach(() => setUp());
  afterEach(() => vi.clearAllMocks());

  it("lists the main account first, then the rest alphabetically, marking main and hidden", async () => {
    await renderSection();

    const [main, cash, savings] = screen.getAllByRole("listitem");
    expect(main).toHaveTextContent(/^mBankMainPLNMembers$/);
    expect(cash).toHaveTextContent(/^cashPLNMembers$/);
    expect(savings).toHaveTextContent(/^SavingsHiddenPLNMembers$/);
  });

  it("offers the main account only Edit; another account can be made main, hidden or deleted", async () => {
    const events = await renderSection();

    let menu = await openMenu(events, "mBank");
    expect(within(menu).getAllByRole("menuitem").map(({ textContent }) => textContent)).toEqual(["Edit"]);
    await events.keyboard("{Escape}");

    menu = await openMenu(events, "cash");
    expect(within(menu).getAllByRole("menuitem").map(({ textContent }) => textContent)).toEqual([
      "Edit",
      "Make main",
      "Hide",
      "Delete",
    ]);
    await events.click(within(menu).getByRole("menuitem", { name: "Make main" }));
    await waitFor(() => expect(budgetApi.setMainBudgetAccount).toHaveBeenCalledWith(budget, "cash"));
  });

  it("shows a hidden account again, and never offers to make it main", async () => {
    const events = await renderSection();

    const menu = await openMenu(events, "Savings");
    expect(within(menu).queryByRole("menuitem", { name: "Make main" })).not.toBeInTheDocument();
    await events.click(within(menu).getByRole("menuitem", { name: "Show" }));

    await waitFor(() =>
      expect(budgetApi.updateBudgetAccount).toHaveBeenCalledWith(budget, "savings", { hidden: false }),
    );
  });

  it("deletes after a confirmation with the transaction count, or hides instead", async () => {
    const events = await renderSection();

    await events.click(within(await openMenu(events, "cash")).getByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete cash?" });
    expect(await within(dialog).findByText("cash and its 3 transactions will be deleted. This can't be undone.")).toBeInTheDocument();

    await events.click(within(dialog).getByRole("button", { name: "Hide instead" }));
    await waitFor(() => expect(budgetApi.updateBudgetAccount).toHaveBeenCalledWith(budget, "cash", { hidden: true }));
    expect(budgetApi.deleteBudgetAccount).not.toHaveBeenCalled();

    await events.click(within(await openMenu(events, "cash")).getByRole("menuitem", { name: "Delete" }));
    const again = await screen.findByRole("dialog", { name: "Delete cash?" });
    await events.click(await within(again).findByRole("button", { name: "Delete account", hidden: false }));
    await waitFor(() => expect(budgetApi.deleteBudgetAccount).toHaveBeenCalledWith(budget, "cash"));
  });

  it("deletes an account without transactions without suggesting to hide it", async () => {
    vi.mocked(budgetApi.countBudgetAccountTransactions).mockResolvedValue(0);
    const events = await renderSection();

    await events.click(within(await openMenu(events, "cash")).getByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete cash?" });
    expect(await within(dialog).findByText("cash will be deleted. This can't be undone.")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Hide instead" })).not.toBeInTheDocument();
  });

  it("adds an account in the main currency by default", async () => {
    const events = await renderSection();

    await events.click(screen.getByRole("button", { name: "Add account" }));
    const dialog = await screen.findByRole("dialog", { name: "Add account" });
    await events.type(within(dialog).getByLabelText("Account name"), "  Revolut ");
    await events.click(within(dialog).getByRole("button", { name: "Add account" }));

    await waitFor(() =>
      expect(budgetApi.addBudgetAccount).toHaveBeenCalledWith(budget, { name: "Revolut", defaultCurrency: "PLN" }),
    );
  });

  it("explains the section in a tooltip beside its title", async () => {
    const events = await renderSection();

    await events.click(screen.getByRole("button", { name: "More about: Main currency" }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent("Totals, the Planner and the charts use this currency.");
  });

  it("locks an account's currency and the main currency once transactions exist", async () => {
    setUp({ withTransactions: ["cash"] });
    const events = await renderSection();

    // Locked: shown as a row, not a select
    await waitFor(() => expect(screen.getByText("Locked: your budget already has transactions.")).toBeInTheDocument());
    expect(screen.getByText("PLN · Polish Zloty")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Main currency" })).not.toBeInTheDocument();
    await events.click(within(await openMenu(events, "cash")).getByRole("menuitem", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit account" });
    expect(within(dialog).getByText("The currency can't be changed once the account has transactions.")).toBeInTheDocument();
  });

  it("lets the main currency change before the first transaction", async () => {
    await renderSection();

    expect(await screen.findByText("You can change it until your first transaction.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Main currency" })).toBeEnabled();
  });

  describe("shared accounts", () => {
    const household = (ownerId: string) =>
      account("household", "Household", {
        shared: true,
        ownerId,
        members: [
          { uid: "ana", username: "Ana" },
          { uid: "user-1", username: "Me" },
        ],
      });

    it("marks a shared account and names its owner", async () => {
      vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue([account("main", "mBank"), household("ana")]);
      await renderSection();

      const [, row] = screen.getAllByRole("listitem");
      expect(row).toHaveTextContent(/^HouseholdSharedPLN · owner: AnaMembers$/);
    });

    it("tells the Account owner it is theirs", async () => {
      vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue([account("main", "mBank"), household("user-1")]);
      await renderSection();

      expect(screen.getByText("PLN · you are the Account owner")).toBeInTheDocument();
    });

    it("lets a Co-owner make it main or hide it for themselves; the owner's actions are disabled with the reason", async () => {
      vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue([account("main", "mBank"), household("ana")]);
      const events = await renderSection();

      const menu = await openMenu(events, "Household");
      const items = within(menu).getAllByRole("menuitem");
      expect(items.map(({ textContent }) => textContent)).toEqual([
        "EditOnly the Account owner can do this",
        "Make main",
        "Hide account for you",
        "DeleteOnly the Account owner can do this",
      ]);
      expect(items[0]).toHaveAttribute("aria-disabled", "true");
      expect(items[3]).toHaveAttribute("aria-disabled", "true");
      await events.click(within(menu).getByRole("menuitem", { name: "Hide account for you" }));
      await waitFor(() =>
        expect(budgetApi.updateBudgetAccount).toHaveBeenCalledWith(budget, "household", { hidden: true }),
      );
    });

    it("tells the Account owner a shared account is deleted for every member", async () => {
      vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue([account("main", "mBank"), household("user-1")]);
      const events = await renderSection();

      await events.click(within(await openMenu(events, "Household")).getByRole("menuitem", { name: "Delete" }));
      const dialog = await screen.findByRole("dialog", { name: "Delete Household?" });
      expect(
        within(dialog).getByText("It is deleted for every member of this shared account, and each of them is notified."),
      ).toBeInTheDocument();
      await events.click(await within(dialog).findByRole("button", { name: "Delete account" }));
      await waitFor(() => expect(budgetApi.deleteBudgetAccount).toHaveBeenCalledWith(budget, "household"));
    });

    it("locks the main currency while an account is shared", async () => {
      vi.mocked(budgetApi.getBudgetAccounts).mockResolvedValue([account("main", "mBank"), household("ana")]);
      await renderSection();

      expect(
        await screen.findByText("Locked: every member of a shared account uses the same main currency."),
      ).toBeInTheDocument();
    });
  });

  describe("members", () => {
    const person = (uid: string, username: string) => ({ uid, username, avatarUrl: "" });

    beforeEach(() => {
      vi.mocked(budgetApi.getBudgetAccountMembers).mockResolvedValue({
        ownerId: "user-1",
        members: [person("user-1", "Me")],
        invitations: [{ ...person("ana", "Ana"), createdAt: 1 }],
      });
      vi.mocked(budgetApi.getBudgetInviteCandidates).mockResolvedValue([
        { ...person("ana", "Ana"), blocked: "invited" },
        { ...person("bob", "Bob"), blocked: null },
        { ...person("cyd", "Cyd"), blocked: "noBudget" },
      ]);
      vi.mocked(budgetApi.inviteToBudgetAccount).mockResolvedValue();
      vi.mocked(budgetApi.cancelBudgetInvitation).mockResolvedValue();
    });

    const openMembers = async (events: ReturnType<typeof userEvent.setup>) => {
      await events.click(screen.getByRole("button", { name: "Members of cash" }));
      return screen.findByRole("dialog", { name: "cash" });
    };

    it("lists the owner and the pending invitations; the owner cancels one", async () => {
      const events = await renderSection();

      const panel = await openMembers(events);

      expect(await within(panel).findByText("Me (you)")).toBeInTheDocument();
      expect(within(panel).getByText("Account owner")).toBeInTheDocument();
      expect(within(panel).getByText("Sent invitations · 1")).toBeInTheDocument();
      expect(within(panel).getByText("2 of 6 places taken · invited friends count")).toBeInTheDocument();
      await events.click(within(panel).getByRole("button", { name: "invitations.cancelOf" }));
      await waitFor(() => expect(budgetApi.cancelBudgetInvitation).toHaveBeenCalledWith(budget, "cash", "ana"));
    });

    it("invites a friend; blocked friends show why", async () => {
      const events = await renderSection();
      const panel = await openMembers(events);

      await events.click(await within(panel).findByRole("button", { name: "Invite a friend" }));
      const dialog = await screen.findByRole("dialog", { name: "Invite a friend to cash" });

      expect(await within(dialog).findByText("Already invited")).toBeInTheDocument();
      expect(within(dialog).getByText("Has to set up or unlock the Budget first")).toBeInTheDocument();
      // Only Bob can be invited
      expect(within(dialog).getAllByRole("button", { name: "Send invitation" })).toHaveLength(1);
      await events.click(within(dialog).getByRole("button", { name: "Send invitation" }));
      await waitFor(() => expect(budgetApi.inviteToBudgetAccount).toHaveBeenCalledWith(budget, "cash", "bob", { trustedFingerprint: undefined }));
    });

    it("shows the Key change warning for a changed key; trusting the new key sends the invitation", async () => {
      vi.mocked(budgetApi.inviteToBudgetAccount).mockRejectedValueOnce(
        new Error("planning:errors.budget.publicKeyChanged"),
      );
      vi.mocked(budgetApi.getBudgetSafetyCode).mockResolvedValue({ groups: ["12345", "67890", "12345", "67890"], fingerprint: "new-key" });
      const events = await renderSection();
      const panel = await openMembers(events);
      await events.click(await within(panel).findByRole("button", { name: "Invite a friend" }));
      const dialog = await screen.findByRole("dialog", { name: "Invite a friend to cash" });

      await events.click(await within(dialog).findByRole("button", { name: "Send invitation" }));
      const warning = await screen.findByRole("dialog", { name: "Bob’s key has changed" });

      expect(await within(warning).findByLabelText("Safety code")).toHaveTextContent("12345678901234567890");
      expect(budgetApi.getBudgetSafetyCode).toHaveBeenCalledWith(budget, "bob");
      await events.click(within(warning).getByRole("button", { name: "Trust the new key and invite" }));
      await waitFor(() =>
        expect(budgetApi.inviteToBudgetAccount).toHaveBeenLastCalledWith(budget, "cash", "bob", { trustedFingerprint: "new-key" }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Bob’s key has changed" })).not.toBeInTheDocument());
      expect(screen.queryByRole("dialog", { name: "Invite a friend to cash" })).not.toBeInTheDocument();
    });

    it("cancelling the Key change warning sends nothing", async () => {
      vi.mocked(budgetApi.inviteToBudgetAccount).mockRejectedValueOnce(
        new Error("planning:errors.budget.publicKeyChanged"),
      );
      vi.mocked(budgetApi.getBudgetSafetyCode).mockResolvedValue({ groups: ["12345", "67890", "12345", "67890"], fingerprint: "new-key" });
      const events = await renderSection();
      const panel = await openMembers(events);
      await events.click(await within(panel).findByRole("button", { name: "Invite a friend" }));
      const dialog = await screen.findByRole("dialog", { name: "Invite a friend to cash" });
      await events.click(await within(dialog).findByRole("button", { name: "Send invitation" }));
      const warning = await screen.findByRole("dialog", { name: "Bob’s key has changed" });

      await events.click(within(warning).getByRole("button", { name: "Cancel" }));

      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Bob’s key has changed" })).not.toBeInTheDocument());
      expect(budgetApi.inviteToBudgetAccount).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("dialog", { name: "Invite a friend to cash" })).toBeInTheDocument();
    });

    it("compares the Safety code with another member, not with oneself", async () => {
      vi.mocked(budgetApi.getBudgetAccountMembers).mockResolvedValue({
        ownerId: "user-1",
        members: [person("user-1", "Me"), person("ana", "Ana")],
        invitations: [],
      });
      vi.mocked(budgetApi.getBudgetSafetyCode).mockResolvedValue({ groups: ["12345", "67890", "12345", "67890"], fingerprint: "new-key" });
      const events = await renderSection();
      const panel = await openMembers(events);

      expect(await within(panel).findAllByRole("button", { name: /Compare the Safety code/ })).toHaveLength(1);
      await events.click(within(panel).getByRole("button", { name: "Compare the Safety code with Ana" }));
      const dialog = await screen.findByRole("dialog", { name: "Safety code with Ana" });

      expect(await within(dialog).findByLabelText("Safety code")).toHaveTextContent("12345678901234567890");
      expect(budgetApi.getBudgetSafetyCode).toHaveBeenCalledWith(budget, "ana");
    });

    it("hides the owner actions from a Co-owner", async () => {
      vi.mocked(budgetApi.getBudgetAccountMembers).mockResolvedValue({
        ownerId: "ana",
        members: [person("ana", "Ana"), person("user-1", "Me")],
        invitations: [{ ...person("bob", "Bob"), createdAt: 1 }],
      });
      const events = await renderSection();

      const panel = await openMembers(events);

      expect(await within(panel).findByText("Co-owner")).toBeInTheDocument();
      expect(within(panel).queryByRole("button", { name: "Invite a friend" })).not.toBeInTheDocument();
      expect(within(panel).queryByRole("button", { name: /Cancel the invitation/ })).not.toBeInTheDocument();
      expect(within(panel).getByText("Only the Account owner, Ana, invites and removes members.")).toBeInTheDocument();
    });

    it("the owner removes a Co-owner after a confirmation", async () => {
      vi.mocked(budgetApi.getBudgetAccountMembers).mockResolvedValue({
        ownerId: "user-1",
        members: [person("user-1", "Me"), person("ana", "Ana")],
        invitations: [],
      });
      vi.mocked(budgetApi.removeBudgetAccountMember).mockResolvedValue();
      const events = await renderSection();
      const panel = await openMembers(events);

      // Only Co-owners have the owner's actions, in their More menu
      expect(within(panel).getAllByRole("button", { name: /^More actions for / })).toHaveLength(1);
      await events.click(await within(panel).findByRole("button", { name: "More actions for Ana" }));
      await events.click(await screen.findByRole("menuitem", { name: "Remove Ana from the account" }));
      const dialog = await screen.findByRole("dialog", { name: "Remove Ana from cash?" });
      expect(budgetApi.removeBudgetAccountMember).not.toHaveBeenCalled();
      await events.click(within(dialog).getByRole("button", { name: "Remove" }));

      await waitFor(() => expect(budgetApi.removeBudgetAccountMember).toHaveBeenCalledWith(budget, "cash", "ana"));
    });

    it("the owner hands ownership to a Co-owner after a confirmation, and may leave only afterwards", async () => {
      const owned = { ownerId: "user-1", members: [person("user-1", "Me"), person("ana", "Ana")], invitations: [] };
      vi.mocked(budgetApi.getBudgetAccountMembers).mockResolvedValue(owned);
      vi.mocked(budgetApi.transferBudgetAccountOwnership).mockImplementation(async () => {
        vi.mocked(budgetApi.getBudgetAccountMembers).mockResolvedValue({ ...owned, ownerId: "ana" });
      });
      const events = await renderSection();
      const panel = await openMembers(events);

      expect(await within(panel).findByText("To leave the account, make a Co-owner the owner first.")).toBeInTheDocument();
      expect(within(panel).queryByRole("button", { name: "Leave account" })).not.toBeInTheDocument();
      expect(within(panel).getAllByRole("button", { name: /^More actions for / })).toHaveLength(1);
      await events.click(within(panel).getByRole("button", { name: "More actions for Ana" }));
      await events.click(await screen.findByRole("menuitem", { name: "Make Ana the Account owner" }));
      const dialog = await screen.findByRole("dialog", { name: "Make Ana the owner of cash?" });
      expect(budgetApi.transferBudgetAccountOwnership).not.toHaveBeenCalled();
      await events.click(within(dialog).getByRole("button", { name: "Make owner" }));

      await waitFor(() => expect(budgetApi.transferBudgetAccountOwnership).toHaveBeenCalledWith(budget, "cash", "ana"));
      // Roles swapped: the former owner is a Co-owner who may leave
      expect(await within(panel).findByRole("button", { name: "Leave account" })).toBeInTheDocument();
      expect(within(panel).queryByRole("button", { name: /the Account owner$/ })).not.toBeInTheDocument();
    });

    it("a Co-owner leaves after a confirmation, and the panel closes", async () => {
      vi.mocked(budgetApi.getBudgetAccountMembers).mockResolvedValue({
        ownerId: "ana",
        members: [person("ana", "Ana"), person("user-1", "Me")],
        invitations: [],
      });
      vi.mocked(budgetApi.leaveBudgetAccount).mockResolvedValue();
      const events = await renderSection();
      const panel = await openMembers(events);

      expect(within(panel).queryByRole("button", { name: /from the account$/ })).not.toBeInTheDocument();
      await events.click(await within(panel).findByRole("button", { name: "Leave account" }));
      const dialog = await screen.findByRole("dialog", { name: "Leave cash?" });
      await events.click(within(dialog).getByRole("button", { name: "Leave account" }));

      await waitFor(() => expect(budgetApi.leaveBudgetAccount).toHaveBeenCalledWith(budget, "cash"));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "cash" })).not.toBeInTheDocument());
    });
  });
});
