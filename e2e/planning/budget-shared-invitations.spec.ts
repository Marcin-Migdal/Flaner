import { expect, test } from "@playwright/test";
import type { AppNotification } from "../../packages/shared/src/api/notifications/types";
import { expectedSafetyCode, openBudgetAs, pinPublicKeys, seedBudget } from "../support/helpers/budget";
import { createUser, readDocument, readNotifications, seedFriendship } from "../support/helpers/emulator";
import { AppShellPage } from "../support/pages/AppShell.page";
import { BudgetSettingsPage } from "../support/pages/BudgetSettings.page";

const PASSPHRASE = "purple tractor sings loudly";
const INVITED = /invited|zaproszony/i;

test.describe("Budget account invitations", () => {
  // Every unlock runs 600,000 PBKDF2 rounds in the browser, and these flows span two contexts
  test.slow();

  test("an invitation is cancelled, rejected and accepted, and the owner is told each answer", async ({ browser }) => {
    const [ownerUser, friendUser] = await Promise.all([createUser(), createUser()]);
    await seedFriendship(ownerUser, friendUser);
    const [owner, friend] = await Promise.all([
      seedBudget(ownerUser, { passphrase: PASSPHRASE, accountName: "Wallet" }),
      seedBudget(friendUser, { passphrase: PASSPHRASE, accountName: "Pocket" }),
    ]);
    const [ownerPage, friendPage] = await Promise.all([
      openBudgetAs(browser, owner, PASSPHRASE),
      openBudgetAs(browser, friend, PASSPHRASE),
    ]);
    const ownerSettings = new BudgetSettingsPage(ownerPage);
    const friendSettings = new BudgetSettingsPage(friendPage);
    const accountId = owner.account.id;
    const invitationPath = `budget_invitations/${accountId}_${friendUser.uid}`;
    const invitedNotificationPath = `users/${friendUser.uid}/notifications/budget_invitation_${accountId}`;
    const ownerToldOf = (type: AppNotification["type"]) =>
      expect
        .poll(() => readNotifications(ownerUser))
        .toContainEqual(
          expect.objectContaining({ type, senderUid: friendUser.uid, budgetAccountId: accountId } satisfies Partial<AppNotification>),
        );

    // Cancel: the invitation and the friend's notification of it are gone, the friend sees no banner
    let members = await ownerSettings.inviteFriend("Wallet");
    await expect(ownerSettings.member(members, friendUser.username)).toContainText(INVITED);
    await expect.poll(() => readDocument(invitedNotificationPath)).toBeDefined();
    await ownerSettings.cancelInvitation(members, friendUser.username);
    await expect(ownerSettings.member(members, friendUser.username)).toHaveCount(0);
    await expect.poll(() => readDocument(invitationPath)).toBeUndefined();
    await expect.poll(() => readDocument(invitedNotificationPath)).toBeUndefined();
    await friendPage.reload();
    await expect(friendSettings.lockButton).toBeVisible();
    await expect(friendSettings.reviewInvitationButton).toHaveCount(0);

    // Reject: the owner is told the invitation was declined
    await ownerSettings.sendInvitation(members, "Wallet");
    await expect(ownerSettings.member(members, friendUser.username)).toContainText(INVITED);
    await friendPage.reload();
    await friendSettings.rejectInvitation();
    await expect(friendSettings.reviewInvitationButton).toHaveCount(0);
    await expect(friendSettings.accountRows).toHaveCount(1);
    await ownerToldOf("budget_invitation_rejected");
    await expect.poll(() => readDocument(invitationPath)).toBeUndefined();

    // Accept: the account joins the friend's Budget, and the owner's "accepted" opens Budget Settings
    await ownerPage.reload();
    members = await ownerSettings.inviteFriend("Wallet");
    await expect(ownerSettings.member(members, friendUser.username)).toContainText(INVITED);
    await friendPage.reload();
    await friendSettings.acceptInvitation();
    await expect(friendSettings.accountRows).toHaveCount(2);
    await ownerToldOf("budget_invitation_accepted");
    await ownerPage.goto("/planning/budget/transactions");
    await new AppShellPage(ownerPage, ownerUser).openNotification(/accepted your invitation|zaakceptował/i);
    await expect(ownerPage).toHaveURL(/\/planning\/budget\/settings$/);
  });

  test("a friend's new key shows the Key change warning with the new Safety code; only trusting it invites", async ({
    browser,
  }) => {
    const [ownerUser, friendUser] = await Promise.all([createUser(), createUser()]);
    await seedFriendship(ownerUser, friendUser);
    // The owner pinned the friend's first key when sharing with them earlier
    const firstFriend = await seedBudget(friendUser, { passphrase: PASSPHRASE, accountName: "Pocket" });
    const owner = await seedBudget(ownerUser, {
      passphrase: PASSPHRASE,
      accountName: "Wallet",
      publicKeyPins: await pinPublicKeys([firstFriend]),
    });
    // Then the friend reset their Budget and onboarded again: a new budget identity
    const friend = await seedBudget(friendUser, { passphrase: PASSPHRASE, accountName: "Pocket" });
    const page = await openBudgetAs(browser, owner, PASSPHRASE);
    const settings = new BudgetSettingsPage(page);
    const invitationPath = `budget_invitations/${owner.account.id}_${friendUser.uid}`;

    const members = await settings.inviteFriend("Wallet");
    const warning = settings.keyChangeWarning(friendUser.username);
    await expect(warning).toBeVisible();
    await expect(settings.safetyCode(warning)).toHaveText(await expectedSafetyCode(owner, friend));

    // Cancel sends nothing
    await settings.cancelKeyChange(friendUser.username);
    expect(await readDocument(invitationPath)).toBeUndefined();

    // Trusting the new key sends the invitation
    await settings.sendFromInviteDialog("Wallet");
    await settings.trustNewKey(friendUser.username);
    await expect(settings.inviteDialog("Wallet")).toBeHidden();
    await expect(settings.member(members, friendUser.username)).toContainText(INVITED);
    await expect.poll(() => readDocument(invitationPath)).toMatchObject({ inviteeId: friendUser.uid });
  });
});
