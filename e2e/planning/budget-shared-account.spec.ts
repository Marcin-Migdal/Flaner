import { expect, test, type Browser, type Page } from "@playwright/test";
import type { BudgetAccountDoc } from "../../packages/planning/src/api/budget/types";
import { signIn } from "../support/helpers/auth";
import { seedBudget } from "../support/helpers/budget";
import { createUser, readDocument, seedFriendship, type E2EUser } from "../support/helpers/emulator";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { BudgetSettingsPage } from "../support/pages/BudgetSettings.page";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";

const PASSPHRASE = "purple tractor sings loudly";
const PAYEE = "Corner shop";
const GROCERIES = /groceries|spożywcze/i;
// The chips' full names ("Shopping / Groceries"): the focused picker also announces the pick in its live region
const GROCERIES_CHIP = /\/ (groceries|spożywcze)$/i;
const TOYS = /toys|zabawki/i;
const TOYS_CHIP = /\/ (toys|zabawki)$/i;

// Each member needs their own auth session and their own unlocked Budget
const openBudgetAs = async (browser: Browser, user: E2EUser, accountName: string): Promise<Page> => {
  await seedBudget(user, { passphrase: PASSPHRASE, accountName });
  const page = await (await browser.newContext()).newPage();
  await signIn(page, user);
  await page.goto("/planning/budget/transactions");
  await new BudgetGatePage(page).unlock(PASSPHRASE, { remember: false });
  await expect(new BudgetTransactionsPage(page).emptyStateTitle).toBeVisible();
  return page;
};

test.describe("Budget shared account", () => {
  test("the owner invites a friend, both categorize the same transaction their own way, and the friend leaves", async ({
    browser,
  }) => {
    // Three unlocks (600,000 PBKDF2 rounds each) and a multi-step flow across two contexts
    test.slow();
    const [owner, friend] = await Promise.all([createUser(), createUser()]);
    await seedFriendship(owner, friend);
    // Both have a Budget (the friend's public key included): only a friend with a public key can be invited
    const [ownerPage, friendPage] = await Promise.all([
      openBudgetAs(browser, owner, "Wallet"),
      openBudgetAs(browser, friend, "Pocket"),
    ]);
    const ownerTransactions = new BudgetTransactionsPage(ownerPage);
    const ownerSettings = new BudgetSettingsPage(ownerPage);
    const friendTransactions = new BudgetTransactionsPage(friendPage);
    const friendSettings = new BudgetSettingsPage(friendPage);

    await ownerTransactions.addExpense({ amount: "15", payee: PAYEE });
    await expect(ownerTransactions.addDialog).toBeHidden();
    await ownerTransactions.setRowCategory(PAYEE, "Groceries");
    await expect(ownerTransactions.row(PAYEE).getByText(GROCERIES_CHIP)).toBeVisible();

    // Invite: the friend is listed as invited in the owner's Members sheet
    await ownerSettings.openFromNav();
    const members = await ownerSettings.inviteFriend("Wallet");
    await expect(ownerSettings.member(members, friend.username)).toContainText(/invited|zaproszony/i);

    // Accept from the banner (fetched when a Budget page mounts): the shared account and its transaction join the
    // friend's Budget, uncategorized for them
    await friendSettings.openFromNav();
    await friendSettings.acceptInvitation();
    await expect(friendSettings.accountRows).toHaveCount(2);
    await friendTransactions.openFromNav();
    await expect(friendTransactions.row(PAYEE)).toBeVisible();
    await expect(friendTransactions.row(PAYEE).getByText(/^(choose a category|wybierz kategorię)$/i)).toBeVisible();

    // The friend's own category, while the owner keeps theirs
    await friendTransactions.setRowCategory(PAYEE, "Toys");
    await expect(friendTransactions.row(PAYEE).getByText(TOYS_CHIP)).toBeVisible();
    await expect(friendTransactions.row(PAYEE).getByText(GROCERIES)).toHaveCount(0);
    // The pick shows before it is stored: the rule it teaches is listed once the write is done
    await friendSettings.openFromNav();
    await friendSettings.openTab(/^(rules|reguły)$/i);
    await expect(friendSettings.ruleRow("corner shop")).toBeVisible();
    await friendTransactions.openFromNav();
    // Read back from Firestore: the friend's write kept the owner's entry
    await ownerPage.reload();
    await new BudgetGatePage(ownerPage).unlock(PASSPHRASE);
    await ownerTransactions.openFromNav();
    await expect(ownerTransactions.row(PAYEE).getByText(GROCERIES_CHIP)).toBeVisible();
    await expect(ownerTransactions.row(PAYEE).getByText(TOYS)).toHaveCount(0);

    // Leave: the account and its transaction disappear from the friend's Budget, the owner keeps both
    await friendSettings.openFromNav();
    await friendSettings.leaveAccount("Wallet");
    await expect(friendSettings.accountRows).toHaveCount(1);
    await expect(friendSettings.accountRows.first()).toContainText("Pocket");
    await friendTransactions.openFromNav();
    await expect(friendTransactions.row(PAYEE)).toHaveCount(0);

    const accountId = String((await readDocument(`budget_profiles/${owner.uid}`))?.mainAccountId);
    await expect
      .poll(() => readDocument(`budget_accounts/${accountId}`))
      .toMatchObject({ memberIds: [owner.uid] } satisfies Partial<BudgetAccountDoc>);
    await expect(ownerTransactions.row(PAYEE)).toBeVisible();
  });
});
