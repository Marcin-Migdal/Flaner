import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { createUser, seedDashboard, seedSplitGroup, seedSpool, seedTemplate } from "../support/helpers/emulator";
import { expectNoHorizontalScroll, expectNothingCutOff } from "../support/helpers/viewport";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";
import { SchedulerPage } from "../support/pages/Scheduler.page";
import { StartPage } from "../support/pages/Start.page";

/** High enough to list the people in each split group */
const SPLITS_WITH_PEOPLE = { id: "splits", phone: { x: 0, y: 0, w: 2, h: 4 }, desktop: { x: 0, y: 0, w: 3, h: 4 } };

const MEDIUM_SPOOLER = { id: "spooler", phone: { x: 0, y: 0, w: 2, h: 3 }, desktop: { x: 0, y: 0, w: 3, h: 3 } };

const EVENT_FORM_MODULE = /AddEventForm/;

test.describe("Quick actions on Start", () => {
  test("adds an event without leaving Start", async ({ page }) => {
    await signInAsNewUser(page);
    const start = new StartPage(page);
    await start.goto();

    await start.addEventAction.click();
    await start.createEvent("Dinner at Anna's");

    await expect(start.eventForm).toBeHidden();
    await expect(page).toHaveURL(/:\d+\/$/);
    await expect(start.widget("Calendar")).toBeVisible();

    const scheduler = new SchedulerPage(page);
    await scheduler.goto();
    await expect(scheduler.root).toHaveText("Dinner at Anna's");
  });

  test("Add an expense waits for a split group, then adds to it on Start, where Splits shows the new balance", async ({ page }) => {
    const [user, friend] = [await signInAsNewUser(page), await createUser()];
    await seedDashboard(user, [SPLITS_WITH_PEOPLE], ["addExpense"]);
    const start = new StartPage(page);
    await start.goto();

    await expect(start.addExpenseAction).toHaveAttribute("aria-disabled", "true");
    await start.addExpenseAction.hover();
    await expect(start.tooltip).toHaveText("Create a split group first");

    // Somebody adds the user to a split group: no reload is needed
    await seedSplitGroup([friend, user], { name: "Mountain trip", defaultCurrency: "EUR", expenses: [], settlements: [] });
    await expect(start.addExpenseAction).not.toHaveAttribute("aria-disabled");
    await start.addExpenseAction.click();
    await expect(start.expenseForm).toContainText("Mountain trip");
    await start.createExpense("Hut", "50");

    await expect(start.expenseForm).toBeHidden();
    await expect(page).toHaveURL(/:\d+\/$/);
    await expect(start.splitsPerson(friend.username, "Pays you")).toContainText("€25.00");
  });

  test("Settle up at a debt in Splits opens the payment filled in, and the debt then waits for a confirmation", async ({ page }) => {
    const [user, friend] = [await signInAsNewUser(page), await createUser()];
    await seedDashboard(user, [SPLITS_WITH_PEOPLE]);
    await seedSplitGroup([friend, user], { name: "Nothing to pay", defaultCurrency: "EUR", expenses: [], settlements: [] });
    await seedSplitGroup([friend, user], {
      name: "Mountain trip",
      defaultCurrency: "EUR",
      expenses: [
        { amount: 8000, currency: "EUR", date: "2026-06-01", paidBy: friend.uid, splits: [{ userId: user.uid, amount: 8000 }] },
      ],
      settlements: [],
    });
    const start = new StartPage(page);
    await start.goto();

    await start.settleUpButton(friend.username).click();
    await expect(start.settlementForm).toContainText("Mountain trip");
    await expect(start.settlementAmount).toHaveValue("80");
    await start.recordPayment();

    await expect(start.settlementForm).toBeHidden();
    await expect(page).toHaveURL(/:\d+\/$/);
    await expect(start.splitsPerson(friend.username, "You pay")).toContainText("Waiting for confirmation");
    await expect(start.settleUpButton(friend.username)).toHaveCount(0);
  });

  test("without the Splits widget the expense form preselects the most recently changed of several split groups", async ({ page }) => {
    const [user, friend] = [await signInAsNewUser(page), await createUser()];
    await seedDashboard(user, [], ["addExpense"]);
    for (const name of ["Oldest", "Middle", "Latest"]) {
      await seedSplitGroup([friend, user], { name, defaultCurrency: "EUR", expenses: [], settlements: [] });
    }
    const start = new StartPage(page);
    await start.goto();
    // The check of the action has already saved one of them, any of the three, on this device
    await start.addExpenseAction.click();
    await expect(start.expenseForm).toContainText("Latest");
  });

  test("Add a spool, then Record a print become possible one after the other, and the widget follows", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedDashboard(user, [MEDIUM_SPOOLER], ["recordPrint", "addSpool"]);
    const start = new StartPage(page);
    await start.goto();
    await expect(start.recordPrintAction).toHaveAttribute("aria-disabled", "true");
    await expect(start.addSpoolAction).toHaveAttribute("aria-disabled", "true");
    await start.addSpoolAction.hover();
    await expect(start.tooltip).toHaveText("Add a template first");

    await seedTemplate(user, { type: "Matte", colorName: "Charcoal" });
    await page.reload();
    await expect(start.recordPrintAction).toHaveAttribute("aria-disabled", "true");
    await expect(start.addSpoolAction).not.toHaveAttribute("aria-disabled");
    await start.addSpoolAction.click();
    await start.createSpool("PLA Matte · Charcoal");
    await expect(start.spoolForm).toBeHidden();

    // The only spool is chosen at once
    await expect(start.recordPrintAction).not.toHaveAttribute("aria-disabled");
    await start.recordPrintAction.click();
    await start.recordPrint("98.5");
    await expect(start.printForm).toBeHidden();
    // 1000 g − 98.5 g − 1.5 g of startup waste
    await expect(start.widgetRows("Spooler")).toHaveText([/PLA Matte Charcoal900 g/]);
    await expect(page).toHaveURL(/:\d+\/$/);
  });

  test("a print goes to the spool picked in the form, or to the one whose button was clicked in the widget", async ({ page }) => {
    const user = await signInAsNewUser(page);
    await seedDashboard(user, [MEDIUM_SPOOLER], ["recordPrint"]);
    await seedSpool(user, { name: "White", currentWeight: 500 });
    await seedSpool(user, { name: "Red", currentWeight: 700 });
    const start = new StartPage(page);
    await start.goto();
    await expect(start.widgetRows("Spooler")).toHaveText([/White500 g/, /Red700 g/]);

    await start.recordPrintAction.click();
    await start.pickSpool("Red");
    await start.recordPrint("298.5");
    await expect(start.widgetRows("Spooler")).toHaveText([/Red400 g/, /White500 g/]);

    await start.recordPrintButton("White").click();
    await expect(start.printForm).toContainText("500 g left");
    await start.recordPrint("98.5");
    await expect(start.widgetRows("Spooler")).toHaveText([/Red400 g/, /White400 g/]);
    await expect(page).toHaveURL(/:\d+\/$/);
  });

  test("a form that fails to load says so in its dialog and opens after trying again", async ({ page }) => {
    await signInAsNewUser(page);
    const start = new StartPage(page);
    await start.goto();
    await expect(start.widget("Calendar")).toBeVisible();
    await page.route(EVENT_FORM_MODULE, (route) => route.abort());

    await start.addEventAction.click();
    await expect(start.formLoadError).toBeVisible();

    await page.unroute(EVENT_FORM_MODULE);
    await start.tryAgainButton.click();
    await expect(start.eventForm).toBeVisible();
    await expect(start.formLoadError).toBeHidden();
  });

  test("leads to the add form in Transactions through the first setup and an unlock, and opens it only once", async ({
    page,
  }) => {
    // Onboarding and unlock each run 600,000 PBKDF2 rounds in the browser
    test.slow();
    const passphrase = "purple tractor sings loudly";
    await signInAsNewUser(page);
    const start = new StartPage(page);
    const gate = new BudgetGatePage(page);
    const transactions = new BudgetTransactionsPage(page);
    await start.goto();

    await start.addTransactionAction.click();
    await gate.completeOnboarding({ passphrase, accountName: "Main" });
    await expect(transactions.addDialog).toBeVisible();

    // Keys live in memory only: a reload locks the budget, and the form stays closed after the unlock
    await page.reload();
    await gate.unlock(passphrase, { remember: false });
    await expect(transactions.heading).toBeVisible();
    await expect(transactions.emptyStateTitle).toBeVisible();
    await expect(transactions.addDialog).toBeHidden();

    // From a locked budget the form opens after the unlock
    await start.goto();
    await start.addTransactionAction.click();
    await gate.unlock(passphrase, { remember: false });
    await expect(transactions.addDialog).toBeVisible();

    await page.goBack();
    await expect(start.heading).toBeVisible();
    await page.goForward();
    await expect(transactions.emptyStateTitle).toBeVisible();
    await expect(transactions.addDialog).toBeHidden();
  });

  test("the strip stays one row at every width, with the rest under More", async ({ page }) => {
    await seedDashboard(await signInAsNewUser(page), [], ["addEvent", "addTransaction"]);
    const start = new StartPage(page);
    await start.goto();
    await expect(start.addTransactionAction).toBeVisible();
    await expect(start.moreActionsButton).toBeHidden();

    await page.setViewportSize({ width: 280, height: 700 });
    await expect(start.addEventAction).toBeVisible();
    await expect(start.addTransactionAction).toBeHidden();
    await expectNoHorizontalScroll(page);
    await expectNothingCutOff(page);

    await start.moreActionsButton.click();
    await expect(start.moreActions).toHaveText(["Add a transaction"]);
    await start.closeMoreActions();

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(start.addTransactionAction).toBeVisible();
    await expect(start.moreActionsButton).toBeHidden();
  });
});
