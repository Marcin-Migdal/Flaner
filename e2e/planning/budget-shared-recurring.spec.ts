import { expect, test } from "@playwright/test";
import { format, subMonths } from "date-fns";
import {
  expenseCategoryId,
  openBudgetAs,
  readRecurring,
  seedBudget,
  seedSharedAccount,
  seedTransactions,
} from "../support/helpers/budget";
import { createUser } from "../support/helpers/emulator";
import { BudgetTransactionsPage } from "../support/pages/BudgetTransactions.page";

const PASSPHRASE = "purple tractor sings loudly";
const PAID = /^(paid|opłacone)$/i;

const day = (date: Date) => format(date, "yyyy-MM-dd");

// #326: each member's client matches the other members' transactions to its own entries once per Budget page load
test.describe("Shared account recurring transactions", () => {
  // Two unlocks (600,000 PBKDF2 rounds each) across two contexts
  test.slow();

  test("a recurring transaction made by the owner is paid for the Co-owner after their Budget loads", async ({ browser }) => {
    const [owner, member] = await Promise.all(
      [createUser(), createUser()].map(async (user, index) =>
        seedBudget(await user, { passphrase: PASSPHRASE, accountName: ["Wallet", "Pocket"][index] }),
      ),
    );
    const household = await seedSharedAccount(owner, [member], { name: "Household" });
    const today = new Date();
    // Only the owner has categorized them: the Co-owner has no entry of their own
    await seedTransactions(household, [
      { date: day(subMonths(today, 2)), payee: "Streamly", amount: 4300, categories: { [owner.user.uid]: expenseCategoryId(owner, "Groceries") } },
      { date: day(subMonths(today, 1)), payee: "Streamly", amount: 4300, categories: { [owner.user.uid]: expenseCategoryId(owner, "Groceries") } },
    ]);
    const entryOf = async (uid: string) => (await readRecurring(household)).at(0)?.members[uid];

    const ownerPage = await openBudgetAs(browser, owner, PASSPHRASE);
    const ownerTransactions = new BudgetTransactionsPage(ownerPage);
    await ownerPage.goto(`/planning/budget/transactions?month=${format(subMonths(today, 2), "yyyy-MM")}`);
    await ownerTransactions.makeRecurring("Streamly");
    await expect.poll(async () => Object.keys((await entryOf(owner.user.uid))?.occurrences ?? {})).toHaveLength(2);
    const ownerEntry = await entryOf(owner.user.uid);

    // The Co-owner only opens their Budget: the sync matches both payments for them
    const memberPage = await openBudgetAs(browser, member, PASSPHRASE);
    await expect.poll(async () => Object.keys((await entryOf(member.user.uid))?.occurrences ?? {})).toHaveLength(2);
    expect(await entryOf(owner.user.uid)).toEqual(ownerEntry);

    const memberTransactions = new BudgetTransactionsPage(memberPage);
    await memberPage.reload();
    await memberTransactions.openFromNav();
    await memberTransactions.openRecurringTab();
    await memberTransactions.expandRecurring("Streamly");
    await expect(memberTransactions.recurringRow("Streamly").getByText(PAID)).toHaveCount(2);
  });
});
