import { expect, test } from "@playwright/test";
import { signIn } from "../support/helpers/auth";
import { seedBudget, seedBudgetInvitation } from "../support/helpers/budget";
import {
  createUser,
  readDocument,
  readNotifications,
  seedDashboard,
  seedEvent,
  seedFriendRequest,
  seedNotification,
  seedSplitGroup,
  type E2EUser,
} from "../support/helpers/emulator";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { BudgetSettingsPage } from "../support/pages/BudgetSettings.page";
import { SchedulerPage } from "../support/pages/Scheduler.page";
import { StartPage } from "../support/pages/Start.page";

const WIDGET = "Waiting for you";
const EMPTY = "Nothing is waiting for you";
const PASSPHRASE = "purple tractor sings loudly";

/** "yyyy-MM-dd", `days` from today */
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test.describe("Waiting for you on Start: planning", () => {
  let user: E2EUser;
  let other: E2EUser;
  let start: StartPage;

  test.beforeEach(async ({ page }) => {
    [user, other] = await Promise.all([createUser(), createUser()]);
    await seedDashboard(user, [{ id: "waiting", phone: { x: 0, y: 0, w: 2, h: 4 }, desktop: { x: 0, y: 0, w: 3, h: 4 } }]);
    start = new StartPage(page);
  });

  test("an event waits for a vote until the user has voted, and then for its creator to choose the date", async ({ page }) => {
    const slot = { start: inDays(20), end: inDays(21), color: "blue" } as const;
    const event = await seedEvent(user, { participants: [user], proposedDates: [slot], name: "Trip" });
    await signIn(page, user);
    await start.goto();

    await start.openWaitingAction("Vote");
    await expect(page).toHaveURL(new RegExp(`/planning/scheduling#${event.id}$`));
    await new SchedulerPage(page).markRemainingAsNo(1);
    await expect.poll(async () => (await readDocument(`events/${event.id}`))?.votes).toMatchObject({ [user.uid]: {} });

    await start.goto();
    await expect(start.widgetRows(WIDGET)).toHaveText([/TripEveryone has votedChoose/]);
  });

  test("a settlement is confirmed in the row, which settles the debt and removes its notification", async ({ page }) => {
    const debt = { amount: 5000, currency: "EUR", date: "2026-06-01" };
    const group = await seedSplitGroup([user, other], {
      name: "Shared flat",
      defaultCurrency: "EUR",
      expenses: [{ ...debt, paidBy: user.uid, splits: [{ userId: other.uid, amount: 5000 }] }],
      settlements: [{ ...debt, payerId: other.uid, receiverId: user.uid, status: "pending" }],
    });
    await seedNotification(user, "split_settlement_pending_s0", {
      type: "split_settlement_pending",
      sender: other,
    });
    await signIn(page, user);
    await start.goto();

    await expect(start.widgetRows(WIDGET)).toHaveText([new RegExp(`${other.username} pays back€50.00Shared flat`)]);
    await start.answerWaiting(`${other.username} pays back €50.00`, "Accept");

    await expect(start.widget(WIDGET)).toContainText(EMPTY);
    await expect.poll(async () => (await readDocument(`split_groups/${group.id}`))?.pairBalances).toEqual({});
    await expect.poll(() => readNotifications(user)).toEqual([]);
  });

  test("an account invitation shows while the Budget is locked, and Check opens its terms", async ({ page }) => {
    test.slow(); // The unlock runs 600,000 PBKDF2 rounds in the browser
    const [inviter, invitee] = await Promise.all([
      seedBudget(other, { passphrase: PASSPHRASE, accountName: "Household" }),
      seedBudget(user, { passphrase: PASSPHRASE, accountName: "Pocket" }),
    ]);
    await seedBudgetInvitation(inviter, inviter.account, invitee);
    await signIn(page, user);
    await start.goto();

    await expect(start.widgetRows(WIDGET)).toContainText([`Budget invitation from ${other.username}`]);
    await start.openWaitingAction("Check");
    await new BudgetGatePage(page).unlock(PASSPHRASE);

    const settings = new BudgetSettingsPage(page);
    await expect(settings.invitationTerms).toContainText("Household");
    await settings.closeInvitationTerms();
    await expect(page).toHaveURL(/\/planning\/budget\/settings$/);
  });

  test("the full list filters by kind, and what is answered there leaves the widget", async ({ page }) => {
    const slot = { start: inDays(20), end: inDays(21), color: "blue" } as const;
    await Promise.all([
      seedEvent(user, { participants: [user], proposedDates: [slot], name: "Trip" }),
      seedFriendRequest(other, user),
    ]);
    await signIn(page, user);
    await start.goto();
    await expect(start.widgetRows(WIDGET)).toHaveCount(2);

    await start.openWaitingList();
    const rows = start.waitingList.getByRole("listitem");
    await start.filterWaitingList("Events (1)");
    await expect(rows).toHaveText([/Trip/]);
    await start.filterWaitingList("Invitations and requests (1)");
    await start.answerInWaitingList(other.username, "Decline");

    // Nothing of that kind is left, so everything shows again
    await expect(rows).toHaveText([/Trip/]);
    await start.closeWaitingList();
    await expect(start.widgetRows(WIDGET)).toHaveText([/Trip/]);
  });
});
