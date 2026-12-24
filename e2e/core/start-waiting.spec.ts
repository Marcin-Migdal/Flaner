import { expect, test } from "@playwright/test";
import { signIn } from "../support/helpers/auth";
import {
  createUser,
  readDocument,
  readNotifications,
  seedFriendRequest,
  seedGroup,
  seedGroupInvitation,
  seedGroupMember,
  seedJoinRequest,
  seedNotification,
  type E2EUser,
} from "../support/helpers/emulator";
import { AppShellPage } from "../support/pages/AppShell.page";
import { StartPage } from "../support/pages/Start.page";

const WIDGET = "Waiting for you";

test.describe("Waiting for you on Start", () => {
  let user: E2EUser;
  let other: E2EUser;
  let start: StartPage;
  let shell: AppShellPage;

  test.beforeEach(async ({ page }) => {
    [user, other] = await Promise.all([createUser(), createUser()]);
    start = new StartPage(page);
    shell = new AppShellPage(page, user);
  });

  test("another user's friend request appears, stays after its notification is read, and accepting it removes both", async ({ page }) => {
    await signIn(page, user);
    await start.goto();
    await expect(start.widget(WIDGET)).toContainText("Nothing is waiting for you");

    await seedFriendRequest(other, user);
    const rows = start.widgetRows(WIDGET);
    await expect(rows).toHaveText(new RegExp(`${other.username}Wants to be your friend`));
    // Its notification was read already: the item does not depend on it
    await seedNotification(user, `friend_request_${other.uid}`, { type: "friend_request", sender: other, read: true });
    await page.reload();
    await expect(rows).toHaveCount(1);

    await seedNotification(user, `friend_request_${other.uid}`, { type: "friend_request", sender: other });
    await expect(shell.notificationsButton).toContainText("1");
    await start.answerWaiting(other.username, "Accept");

    await expect(start.widget(WIDGET)).toContainText("Nothing is waiting for you");
    await expect(shell.notificationsButton).not.toContainText("1");
    await expect.poll(() => readDocument(`users/${user.uid}/friendships/${other.uid}`)).toBeDefined();
    expect(await readNotifications(user)).toEqual([]);
  });

  test("a group invitation answered in the notifications list leaves the widget", async ({ page }) => {
    const group = await seedGroup(other, { type: "private", requiresApproval: false });
    await seedGroupInvitation(group, user, other);
    await seedNotification(user, `group_invitation_${group.id}`, {
      type: "group_invitation",
      sender: other,
      groupId: group.id,
      groupName: group.name,
    });
    await signIn(page, user);
    await start.goto();
    await expect(start.widgetRows(WIDGET)).toContainText([`Group invitation from ${other.username}`]);

    await shell.openNotifications();
    await shell.answerNotification(group.name, "decline");

    await expect(start.widgetRows(WIDGET)).toHaveCount(0);
  });

  test("shows join requests only of groups where the user may accept them, and a row opens its group", async ({ page }) => {
    const [own, joined] = await Promise.all([
      seedGroup(user, { type: "public", requiresApproval: true }),
      seedGroup(other, { type: "public", requiresApproval: true }),
    ]);
    const requester = await createUser();
    await seedGroupMember(joined, user);
    await Promise.all([seedJoinRequest(own, other), seedJoinRequest(joined, requester)]);
    await signIn(page, user);
    await start.goto();

    const rows = start.widgetRows(WIDGET);
    await expect(rows).toHaveText([new RegExp(`${other.username}Wants to join: ${own.name}`)]);
    await start.openWaiting(other.username);
    await expect(page).toHaveURL(new RegExp(`/community/groups/${own.id}$`));

    await start.goto();
    await start.answerWaiting(other.username, "Decline");
    await expect(rows).toHaveCount(0);
    await expect.poll(() => readDocument(`groups/${own.id}/requests/${other.uid}`)).toBeUndefined();
  });

  test("on a phone the actions stand under the text and work", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await seedFriendRequest(other, user);
    await signIn(page, user);
    await start.goto();
    await start.answerWaiting(other.username, "Decline");
    await expect(start.widget(WIDGET)).toContainText("Nothing is waiting for you");
  });
});
