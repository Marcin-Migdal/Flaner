import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../support/helpers/auth";
import { expectNoHorizontalScroll, expectNothingCutOff } from "../support/helpers/viewport";
import { BudgetGatePage } from "../support/pages/BudgetGate.page";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";
import { SchedulerPage } from "../support/pages/Scheduler.page";
import { StartPage } from "../support/pages/Start.page";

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
    await signInAsNewUser(page);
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
