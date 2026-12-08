import { expect, test } from "@playwright/test";
import type { BudgetAccountDoc } from "../../packages/planning/src/api/budget/types";
import type { AppNotification } from "../../packages/shared/src/api/notifications/types";
import { signIn } from "../support/helpers/auth";
import {
  expenseCategoryId,
  openBudgetAs,
  readTransactions,
  seedBudget,
  seedBudgetInvitation,
  seedSharedAccount,
  seedTransactions,
  type SeededAccount,
  type SeededBudget,
} from "../support/helpers/budget";
import { createUser, readDocument, readNotifications, type E2EUser } from "../support/helpers/emulator";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { BudgetSettingsPage } from "../support/pages/BudgetSettings.page";

const PASSPHRASE = "purple tractor sings loudly";
const SHARED = "Household";
const TODAY = new Date().toISOString().slice(0, 10);

type ResetScenario = {
  /** Owns the shared account; the one who resets. */
  resetting: SeededBudget;
  /** Joined second: the next owner. */
  next: SeededBudget;
  /** Joined last. */
  last: SeededBudget;
  household: SeededAccount;
  /** An invitation of `resetting` to `next`'s own account. */
  invitationPath: string;
};

/**
 * A shared account of three members (owner first) with a transaction the resetting owner and the next member each
 * categorized, and a pending invitation from the next member to the resetting one.
 */
const seedScenario = async (): Promise<ResetScenario> => {
  const users = await Promise.all([createUser(), createUser(), createUser()]);
  const [resetting, next, last] = await Promise.all(
    users.map((user, index) => seedBudget(user, { passphrase: PASSPHRASE, accountName: ["Wallet", "Pocket", "Purse"][index] })),
  );
  const household = await seedSharedAccount(resetting, [next, last], { name: SHARED });
  await seedTransactions(household, [
    {
      date: TODAY,
      payee: "Corner shop",
      amount: 1500,
      categories: {
        [resetting.user.uid]: expenseCategoryId(resetting, "Groceries"),
        [next.user.uid]: expenseCategoryId(next, "Groceries"),
      },
    },
  ]);
  const invitationPath = await seedBudgetInvitation(next, next.account, resetting);
  return { resetting, next, last, household, invitationPath };
};

const expectNotified = (recipient: E2EUser, type: AppNotification["type"], sender: E2EUser, accountId: string) =>
  expect
    .poll(() => readNotifications(recipient))
    .toContainEqual(
      expect.objectContaining({ type, senderUid: sender.uid, budgetAccountId: accountId } satisfies Partial<AppNotification>),
    );

/** Who has their own categorization of the shared transaction. */
const categorizedBy = async (household: SeededAccount) =>
  (await readTransactions(household, TODAY.slice(0, 7))).flatMap((transaction) => Object.keys(transaction.members));

/** What every reset with the scenario ends in: the account handed to the next member, who is told, and the invitation gone. */
const expectLeftAndHandedOver = async ({ resetting, next, last, household, invitationPath }: ResetScenario) => {
  await expectNotified(next.user, "budget_member_left", resetting.user, household.id);
  await expectNotified(next.user, "budget_ownership_transferred", resetting.user, household.id);
  await expectNotified(last.user, "budget_member_left", resetting.user, household.id);
  expect(await readDocument(invitationPath)).toBeUndefined();
  expect(await readDocument(`budget_keys/${resetting.user.uid}`)).toBeUndefined();
};

test.describe("Reset budget with shared accounts", () => {
  // Every unlock runs 600,000 PBKDF2 rounds in the browser
  test.slow();

  test("unlocked: the dialog lists the shared account to leave; the next member becomes its owner", async ({ browser }) => {
    const scenario = await seedScenario();
    const { resetting, next, last, household } = scenario;
    const page = await openBudgetAs(browser, resetting, PASSPHRASE);
    const settings = new BudgetSettingsPage(page);
    const gate = new BudgetGatePage(page);

    // Only the shared account: not the private one, nor the account the user is merely invited to
    const dialog = await settings.openReset();
    await expect(settings.resetSharedAccounts(dialog)).toHaveText([SHARED]);
    await gate.confirmReset(dialog);
    await expect(gate.onboardingHeading).toBeVisible();

    await expect
      .poll(() => readDocument(`budget_accounts/${household.id}`))
      .toMatchObject({ ownerId: next.user.uid, memberIds: [next.user.uid, last.user.uid] } satisfies Partial<BudgetAccountDoc>);
    // The resetting member's categories are erased at once, the others' kept
    expect(await categorizedBy(household)).toEqual([next.user.uid]);
    await expectLeftAndHandedOver(scenario);
  });

  test("locked, from the recovery-key form: the next member to open the Budget erases the leaver's categories", async ({
    browser,
    page,
  }) => {
    const scenario = await seedScenario();
    const { resetting, next, last, household } = scenario;
    const gate = new BudgetGatePage(page);
    await signIn(page, resetting.user);
    await page.goto("/planning/budget/settings");

    // Locked, the names are encrypted: the dialog counts the shared accounts (the invitation is not one)
    const dialog = await gate.openReset();
    await expect(dialog).toContainText(/leave 1 shared account instead|opuścisz 1 konto współdzielone/i);
    await gate.confirmReset(dialog);
    await expect(gate.onboardingHeading).toBeVisible();

    await expect.poll(() => readDocument(`budget_accounts/${household.id}`)).toMatchObject({
      ownerId: next.user.uid,
      memberIds: [next.user.uid, last.user.uid],
      departedMemberIds: [resetting.user.uid],
    } satisfies Partial<BudgetAccountDoc>);
    expect(await categorizedBy(household)).toEqual([resetting.user.uid, next.user.uid]);
    await expectLeftAndHandedOver(scenario);

    // The next member's unlock strips the departed member's entries and clears the marker
    await openBudgetAs(browser, next, PASSPHRASE);
    await expect.poll(() => categorizedBy(household)).toEqual([next.user.uid]);
    await expect
      .poll(() => readDocument(`budget_accounts/${household.id}`))
      .toMatchObject({ departedMemberIds: [] } satisfies Partial<BudgetAccountDoc>);
  });
});
