import { expect, test } from "@playwright/test";
import { signIn } from "../support/helpers/auth";
import { createUser, seedFriendRequest, seedGroup, seedGroupInvitation, seedNotification, type E2EUser } from "../support/helpers/emulator";
import { AppShellPage } from "../support/pages/AppShell.page";
import { FriendsPage } from "../support/pages/Friends.page";

// #366: invitations are answered in place in the notifications list (popover on desktop, bottom sheet on a phone)

test.describe("Answering invitations from notifications", () => {
  let user: E2EUser;
  let sender: E2EUser;
  let shell: AppShellPage;

  test.beforeEach(async () => {
    [user, sender] = await Promise.all([createUser(), createUser()]);
    await seedFriendRequest(sender, user);
    await seedNotification(user, `friend_request_${sender.uid}`, { type: "friend_request", sender });
  });

  test("a friend request accepted in the popover makes them friends and leaves the list", async ({ page }) => {
    shell = new AppShellPage(page, user);
    await signIn(page, user);

    await shell.openNotifications();
    await shell.answerNotification(sender.username, "accept");

    await expect(shell.notificationsList.getByText(sender.username, { exact: true })).toHaveCount(0);
    await expect(shell.notificationsButton).not.toContainText("1");

    const friends = new FriendsPage(page);
    await friends.goto();
    await expect(friends.friend(sender.username)).toBeVisible();
  });

  test("a group invitation declined in the popover leaves the list", async ({ page }) => {
    const group = await seedGroup(sender, { type: "private", requiresApproval: false });
    await seedGroupInvitation(group, user, sender);
    await seedNotification(user, `group_invitation_${group.id}`, {
      type: "group_invitation",
      sender,
      groupId: group.id,
      groupName: group.name,
    });
    shell = new AppShellPage(page, user);
    await signIn(page, user);

    await shell.openNotifications();
    await expect(shell.notificationsList).toContainText(group.name);
    await shell.answerNotification(group.name, "decline");

    await expect(shell.notificationsList.getByText(group.name)).toHaveCount(0);
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 375, height: 667 } });

    test("the list opens as a bottom sheet over the closed menu, and a friend request is declined there", async ({ page }) => {
      shell = new AppShellPage(page, user);
      await signIn(page, user);

      await shell.openNotificationsFromMenu();
      // The menu closed behind the sheet: only one dialog is open
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await shell.answerNotification(sender.username, "decline");

      await expect(shell.notificationsList.getByText(sender.username, { exact: true })).toHaveCount(0);
    });

    test("the top bar's bell opens the list without the menu", async ({ page }) => {
      shell = new AppShellPage(page, user);
      await signIn(page, user);
      await expect(shell.header.getByRole("button", { name: /^(notifications|powiadomienia) 1$/i })).toBeVisible();

      await shell.openNotifications();

      await expect(page.getByRole("dialog")).toHaveCount(1);
      await expect(shell.notificationsList).toContainText(sender.username);
    });
  });
});
