import { expect, test } from "@playwright/test";
import type { BudgetAccountDoc } from "../../packages/planning/src/api/budget/types";
import type { AppNotification } from "../../packages/shared/src/api/notifications/types";
import { openBudgetAs, seedBudget, seedSharedAccount, type SeededBudget } from "../support/helpers/budget";
import { createUser, readDocument, readNotifications, seedFriendship, type E2EUser } from "../support/helpers/emulator";
import { BudgetSettingsPage } from "../support/pages/BudgetSettings.page";

const PASSPHRASE = "purple tractor sings loudly";
const SHARED = "Household";

/** Users with a seeded Budget each (main accounts Wallet, Pocket, Purse…). */
const budgetsFor = async (count: number): Promise<SeededBudget[]> => {
  const users = await Promise.all(Array.from({ length: count }, () => createUser()));
  const names = ["Wallet", "Pocket", "Purse"];
  return Promise.all(users.map((user, index) => seedBudget(user, { passphrase: PASSPHRASE, accountName: names[index] })));
};

/** Polls `recipient`'s notifications for one of `type` from `sender` about `accountId`. */
const expectNotified = (recipient: E2EUser, type: AppNotification["type"], sender: E2EUser, accountId: string) =>
  expect
    .poll(() => readNotifications(recipient))
    .toContainEqual(
      expect.objectContaining({ type, senderUid: sender.uid, budgetAccountId: accountId } satisfies Partial<AppNotification>),
    );

const readAccount = (accountId: string) => readDocument(`budget_accounts/${accountId}`);

test.describe("Budget shared account members", () => {
  // Every unlock runs 600,000 PBKDF2 rounds in the browser, and these flows span two contexts
  test.slow();

  test("the owner removes a Co-owner and the other one leaves: the account is the owner's alone again", async ({
    browser,
  }) => {
    const [owner, kept, removed] = await budgetsFor(3);
    const household = await seedSharedAccount(owner, [kept, removed], { name: SHARED });
    const [ownerPage, keptPage] = await Promise.all([
      openBudgetAs(browser, owner, PASSPHRASE),
      openBudgetAs(browser, kept, PASSPHRASE),
    ]);
    const ownerSettings = new BudgetSettingsPage(ownerPage);
    const keptSettings = new BudgetSettingsPage(keptPage);
    await expect(ownerSettings.sharedBadge(SHARED)).toBeVisible();

    // Remove: the removed member leaves the list, the other Co-owner is told
    const members = await ownerSettings.openMembers(SHARED);
    await ownerSettings.removeMember(members, removed.user.username);
    await expect(ownerSettings.member(members, removed.user.username)).toHaveCount(0);
    await expect
      .poll(() => readAccount(household.id))
      .toMatchObject({ memberIds: [owner.user.uid, kept.user.uid] } satisfies Partial<BudgetAccountDoc>);
    await expectNotified(kept.user, "budget_member_removed", owner.user, household.id);

    // Leave: the owner is told, and with only the owner left the account is no longer shared
    await keptSettings.leaveAccount(SHARED);
    await expect(keptSettings.accountRows).toHaveCount(1);
    await expectNotified(owner.user, "budget_member_left", kept.user, household.id);
    await expect
      .poll(() => readAccount(household.id))
      .toMatchObject({ memberIds: [owner.user.uid] } satisfies Partial<BudgetAccountDoc>);
    await ownerPage.reload();
    await expect(ownerSettings.accountRow(SHARED)).toBeVisible();
    await expect(ownerSettings.sharedBadge(SHARED)).toHaveCount(0);
  });

  test("the owner hands the account over, then leaves it as a Co-owner; the new owner is told both", async ({ browser }) => {
    const [owner, member] = await budgetsFor(2);
    const household = await seedSharedAccount(owner, [member], { name: SHARED });
    const [ownerPage, memberPage] = await Promise.all([
      openBudgetAs(browser, owner, PASSPHRASE),
      openBudgetAs(browser, member, PASSPHRASE),
    ]);
    const ownerSettings = new BudgetSettingsPage(ownerPage);
    const memberSettings = new BudgetSettingsPage(memberPage);

    // Make owner: the roles swap at once and the new owner is notified
    const members = await ownerSettings.openMembers(SHARED);
    await ownerSettings.makeOwner(members, member.user.username);
    await expect(ownerSettings.member(members, member.user.username)).toContainText(/account owner|właściciel konta/i);
    await expect(ownerSettings.member(members, owner.user.username)).toContainText(/co-owner|współwłaściciel/i);
    await expectNotified(member.user, "budget_ownership_transferred", owner.user, household.id);

    // Now a Co-owner, the former owner can leave; the new owner is told
    await ownerSettings.closeOverlay();
    await ownerSettings.leaveAccount(SHARED);
    await expect(ownerSettings.accountRows).toHaveCount(1);
    await expectNotified(member.user, "budget_member_left", owner.user, household.id);
    await expect
      .poll(() => readAccount(household.id))
      .toMatchObject({ ownerId: member.user.uid, memberIds: [member.user.uid] } satisfies Partial<BudgetAccountDoc>);
    await memberPage.reload();
    await expect(memberSettings.accountRow(SHARED)).toBeVisible();
    await expect(memberSettings.sharedBadge(SHARED)).toHaveCount(0);
  });

  test("only the owner deletes a shared account: members lose it and are told, a pending invitation goes with it", async ({
    browser,
  }) => {
    const [owner, member, invitee] = await budgetsFor(3);
    await seedFriendship(owner.user, invitee.user);
    const household = await seedSharedAccount(owner, [member], { name: SHARED });
    const [ownerPage, memberPage] = await Promise.all([
      openBudgetAs(browser, owner, PASSPHRASE),
      openBudgetAs(browser, member, PASSPHRASE),
    ]);
    const ownerSettings = new BudgetSettingsPage(ownerPage);
    const memberSettings = new BudgetSettingsPage(memberPage);
    const invitationPath = `budget_invitations/${household.id}_${invitee.user.uid}`;

    // A Co-owner cannot delete it
    await expect(await memberSettings.accountMenuItem(SHARED, /^(delete|usuń)/i)).toBeDisabled();
    await memberSettings.closeOverlay();

    // A pending invitation, then the owner deletes the account
    const members = await ownerSettings.inviteFriend(SHARED, invitee.user.username);
    await expect(ownerSettings.member(members, invitee.user.username)).toContainText(/invited|zaproszony/i);
    await expect.poll(() => readDocument(invitationPath)).toBeDefined();
    await ownerSettings.closeOverlay();
    await ownerSettings.deleteAccount(SHARED);
    await expect(ownerSettings.accountRow(SHARED)).toHaveCount(0);

    await expect.poll(() => readAccount(household.id)).toBeUndefined();
    await expect.poll(() => readDocument(invitationPath)).toBeUndefined();
    await expectNotified(member.user, "budget_account_deleted", owner.user, household.id);
    await memberPage.reload();
    await expect(memberSettings.lockButton).toBeVisible();
    await expect(memberSettings.accountRows).toHaveCount(1);
    await expect(memberSettings.accountRow(SHARED)).toHaveCount(0);
  });
});
