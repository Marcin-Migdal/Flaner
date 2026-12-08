import { expect, test } from "@playwright/test";
import { format, subMonths } from "date-fns";
import {
  expenseCategoryId,
  openBudgetAs,
  readRecurring,
  readTransactions,
  seedBudget,
  seedTransactions,
} from "../support/helpers/budget";
import { createUser } from "../support/helpers/emulator";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";

const PASSPHRASE = "purple tractor sings loudly";
const GROCERIES = /^(groceries|spożywcze)$/i;

const day = (date: Date) => format(date, "yyyy-MM-dd");
const monthOf = (date: Date) => format(date, "yyyy-MM");

// #264: an excluded recurring transaction excludes what is matched to it, now and later
test.describe("Excluded recurring transaction", () => {
  // The unlock runs 600,000 PBKDF2 rounds in the browser, and every step re-encrypts the account's months
  test.slow();

  test("exclude, a new match, a hand-restored match, Include and Add to existing", async ({ browser }) => {
    const user = await createUser();
    const budget = await seedBudget(user, { passphrase: PASSPHRASE, accountName: "Wallet" });
    const { account } = budget;
    const categories = { [user.uid]: expenseCategoryId(budget, "Groceries") };
    const today = new Date();
    // Monthly from two months ago: the first payment is matched, last month's occurrence is unpaid
    const [twoAgo, oneAgo, thisMonth] = [subMonths(today, 2), subMonths(today, 1), today].map(monthOf);
    const [firstId, , familyId] = await seedTransactions(account, [
      { date: day(subMonths(today, 2)), payee: "Streamly", amount: 4300, categories },
      // Keeps the month non-empty once Streamly is excluded: a month with only excluded rows shows the empty state
      { date: day(subMonths(today, 2)), payee: "Bakery", amount: 500, categories },
      // Another payee: never matched automatically, only added to the recurring transaction by hand
      { date: day(subMonths(today, 1)), payee: "Streamly Family", amount: 4300, categories },
    ]);
    const page = await openBudgetAs(browser, budget, PASSPHRASE);
    const transactions = new BudgetTransactionsPage(page);
    const openMonth = (month: string, relevance?: "excluded") =>
      page.goto(`/planning/budget/transactions?month=${month}${relevance ? `&relevance=${relevance}` : ""}`);
    const isExcluded = async (month: string, id: string) =>
      (await readTransactions(account, month)).find((transaction) => transaction.id === id)?.members[user.uid]?.excluded;
    const streamlyExcluded = async (month: string) =>
      (await readTransactions(account, month)).find(({ payee }) => payee === "Streamly")?.members[user.uid]?.excluded;
    const recurring = async () => (await readRecurring(account)).at(0)?.members[user.uid];

    await openMonth(twoAgo);
    await transactions.makeRecurring("Streamly");
    await expect.poll(async () => Object.keys((await recurring())?.occurrences ?? {})).toHaveLength(1);

    // Exclude names its matched transaction, which then leaves the list
    await transactions.openRecurringTab();
    const exclude = await transactions.openExcludeRecurring("Streamly");
    await expect(exclude).toContainText(/its 1 matched transaction is excluded too|1 dopasowana transakcja/i);
    await transactions.confirmExcludeRecurring(exclude);
    await expect(transactions.recurringExcludedBadge("Streamly")).toBeVisible();
    await expect.poll(() => isExcluded(twoAgo, firstId)).toBe(true);
    await openMonth(twoAgo);
    await expect(transactions.row("Bakery")).toBeVisible();
    await expect(transactions.row("Streamly")).toHaveCount(0);
    await openMonth(twoAgo, "excluded");
    await expect(transactions.row("Streamly")).toBeVisible();

    // A new matching transaction is excluded and pays this month's occurrence
    await openMonth(thisMonth);
    await transactions.addExpense({ amount: "43", payee: "Streamly", category: GROCERIES });
    await expect(transactions.addDialog).toBeHidden();
    await expect.poll(() => streamlyExcluded(thisMonth)).toBe(true);
    await expect.poll(async () => Object.keys((await recurring())?.occurrences ?? {})).toHaveLength(2);

    // Restored by hand, the first payment stays included while still matched
    await openMonth(twoAgo, "excluded");
    await transactions.restoreTransaction("Streamly");
    await expect(transactions.row("Streamly")).toHaveCount(0);
    await expect.poll(() => isExcluded(twoAgo, firstId)).toBe(false);

    // Include changes no transaction
    await openMonth(thisMonth);
    await transactions.openRecurringTab();
    await transactions.includeRecurring("Streamly");
    await expect(transactions.recurringExcludedBadge("Streamly")).toHaveCount(0);
    await expect.poll(async () => (await recurring())?.excluded).toBeUndefined();
    expect(await isExcluded(twoAgo, firstId)).toBe(false);
    expect(await streamlyExcluded(thisMonth)).toBe(true);

    // Add to existing on an excluded recurring transaction excludes the transaction added
    const excludeAgain = await transactions.openExcludeRecurring("Streamly");
    await transactions.confirmExcludeRecurring(excludeAgain);
    await expect(transactions.recurringExcludedBadge("Streamly")).toBeVisible();
    await openMonth(oneAgo);
    const join = await transactions.openAddToExisting("Streamly Family", "Streamly");
    await expect(join).toContainText(/the transaction is excluded too|transakcja też zostanie wykluczona/i);
    await transactions.saveAddToExisting(join);
    await expect.poll(() => isExcluded(oneAgo, familyId)).toBe(true);
    await expect.poll(async () => Object.keys((await recurring())?.occurrences ?? {})).toHaveLength(3);
  });
});
