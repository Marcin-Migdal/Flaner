import type { BudgetAccount, BudgetRecurring, BudgetTransaction, RepeatRuleInput } from "../../api/budget";
import type { ImportPreviewRow } from "../statementImport";
import { findRecurringSuggestions, recurringFromGroup, type RecurringSuggestionsInput } from "./recurringSuggestions";

let nextId = 0;
const tx = (date: string, overrides: Partial<BudgetTransaction> = {}): BudgetTransaction => ({
  id: `t${(nextId += 1)}`,
  accountId: "acc",
  date,
  type: "expense",
  amount: 5000,
  currency: "PLN",
  amountMain: 5000,
  rate: 1,
  rateDate: date,
  rateOverridden: false,
  payee: "Netflix",
  description: "",
  categoryId: "subscriptions",
  confirmed: true,
  excluded: false,
  ...overrides,
});

const account = (id: string, hidden = false): BudgetAccount => ({
  id,
  name: id,
  defaultCurrency: "PLN",
  hidden,
  createdAt: 0,
});

const find = (transactions: BudgetTransaction[], input: Partial<RecurringSuggestionsInput> = {}) =>
  findRecurringSuggestions({
    transactions,
    accounts: [account("acc"), account("acc2")],
    recurring: [],
    dismissedKeys: [],
    ...input,
  });

describe("findRecurringSuggestions", () => {
  it("suggests a monthly rule from three transactions a month apart", () => {
    const transactions = [tx("2026-03-10"), tx("2026-01-10"), tx("2026-02-10")];
    const [suggestion, ...rest] = find(transactions);

    expect(rest).toEqual([]);
    expect(suggestion).toMatchObject({
      key: "acc|expense|payee:netflix",
      accountId: "acc",
      type: "expense",
      counterparty: "Netflix",
      pattern: { frequency: "monthly", interval: 1, day: 10 },
      amount: 5000,
      currency: "PLN",
      amountMain: 5000,
      amountsVary: false,
      newestFileRowNumber: null,
    });
    expect(suggestion.transactions.map(({ transaction }) => transaction.date)).toEqual([
      "2026-01-10",
      "2026-02-10",
      "2026-03-10",
    ]);
  });

  const keys = (transactions: BudgetTransaction[], input: Partial<RecurringSuggestionsInput> = {}) =>
    find(transactions, input).map((suggestion) => suggestion.key);
  const patternOf = (transactions: BudgetTransaction[]) => find(transactions)[0]?.pattern;

  describe("evidence", () => {
    it("needs three transactions, two are not a pattern", () => {
      expect(find([tx("2026-01-10"), tx("2026-02-10")])).toEqual([]);
    });

    it.each([
      ["weekly", ["2026-01-05", "2026-01-12", "2026-01-19"], { frequency: "weekly", interval: 1, weekdays: [1] }],
      ["every 2 weeks", ["2026-01-02", "2026-01-16", "2026-01-30"], { frequency: "weekly", interval: 2, weekdays: [5] }],
      ["monthly", ["2026-01-15", "2026-02-15", "2026-03-15"], { frequency: "monthly", interval: 1, day: 15 }],
      ["every 2 months", ["2026-01-15", "2026-03-15", "2026-05-15"], { frequency: "monthly", interval: 2, day: 15 }],
      ["every 3 months", ["2026-01-15", "2026-04-15", "2026-07-15"], { frequency: "monthly", interval: 3, day: 15 }],
    ])("finds a %s rhythm", (_, dates, pattern) => {
      expect(patternOf(dates.map((date) => tx(date)))).toEqual(pattern);
    });

    it("accepts a weekly payment a day late", () => {
      expect(patternOf([tx("2026-01-05"), tx("2026-01-13"), tx("2026-01-19")])).toMatchObject({ frequency: "weekly" });
    });

    it("rejects a weekly payment two days late", () => {
      expect(find([tx("2026-01-05"), tx("2026-01-14"), tx("2026-01-19")])).toEqual([]);
    });

    it("accepts a monthly payment three days late", () => {
      expect(patternOf([tx("2026-01-10"), tx("2026-02-13"), tx("2026-03-10")])).toEqual({
        frequency: "monthly",
        interval: 1,
        day: 10,
      });
    });

    it("measures the tolerance from the due date, not from the previous payment", () => {
      // Due on the 10th: 3 days late, then 3 days early (a 25-day gap)
      expect(patternOf([tx("2026-01-10"), tx("2026-02-13"), tx("2026-03-07"), tx("2026-04-10")])).toEqual({
        frequency: "monthly",
        interval: 1,
        day: 10,
      });
    });

    it("rejects payments drifting later every month", () => {
      expect(find([tx("2026-01-01"), tx("2026-02-04"), tx("2026-03-07"), tx("2026-04-10")])).toEqual([]);
    });

    it("rejects a skipped month in a monthly rhythm", () => {
      expect(find([tx("2026-01-10"), tx("2026-02-10"), tx("2026-04-10")])).toEqual([]);
    });

    it("rejects a monthly payment four days late", () => {
      expect(find([tx("2026-01-10"), tx("2026-02-14"), tx("2026-03-10")])).toEqual([]);
    });

    it.each([
      ["6-month", ["2025-01-15", "2025-07-15", "2026-01-15"]],
      ["yearly", ["2024-01-15", "2025-01-15", "2026-01-15"]],
      ["irregular", ["2026-01-15", "2026-02-02", "2026-04-20"]],
      ["mixed weekly and monthly", ["2026-01-05", "2026-01-12", "2026-02-12"]],
    ])("suggests nothing for a %s rhythm", (_, dates) => {
      expect(find(dates.map((date) => tx(date)))).toEqual([]);
    });
  });

  describe("guessed pattern", () => {
    it("uses the oldest transaction's ISO weekday for a weekly rule", () => {
      // Sunday, then Monday (a day late), then Sunday
      expect(patternOf([tx("2026-01-04"), tx("2026-01-12"), tx("2026-01-18")])).toMatchObject({ weekdays: [7] });
    });

    it("uses the most common day of month", () => {
      expect(patternOf([tx("2026-01-12"), tx("2026-02-10"), tx("2026-03-10"), tx("2026-04-11")])).toMatchObject({
        day: 10,
      });
    });

    it('uses "last" when the transactions sit on their month\'s last day', () => {
      expect(patternOf([tx("2026-01-31"), tx("2026-02-28"), tx("2026-03-31")])).toMatchObject({ day: "last" });
    });

    it("keeps a steady 30th as day 30, also when the newest is 30 April", () => {
      expect(patternOf([tx("2026-01-30"), tx("2026-02-28"), tx("2026-03-30"), tx("2026-04-30")])).toMatchObject({
        day: 30,
      });
    });

    it("keeps a plain day 28 that is the last day only in February", () => {
      expect(patternOf([tx("2026-01-28"), tx("2026-02-28"), tx("2026-03-28")])).toMatchObject({ day: 28 });
    });

    it("gives each transaction its nearest due date (its day shift)", () => {
      const [suggestion] = find([tx("2026-01-10"), tx("2026-02-12"), tx("2026-03-10"), tx("2026-04-09")]);
      expect(suggestion.transactions.map(({ transaction, dueDate }) => [transaction.date, dueDate])).toEqual([
        ["2026-01-10", "2026-01-10"],
        ["2026-02-12", "2026-02-10"],
        ["2026-03-10", "2026-03-10"],
        ["2026-04-09", "2026-04-10"],
      ]);
    });

    it("puts a due date in the previous month when that is nearest", () => {
      const [suggestion] = find([tx("2026-01-31"), tx("2026-03-02"), tx("2026-03-31")]);
      expect(suggestion.pattern).toMatchObject({ day: 31 });
      expect(suggestion.transactions[1].dueDate).toBe("2026-02-28");
    });
  });

  describe("amounts", () => {
    it("leaves a one-off amount outside ±15% of the median out of the group", () => {
      const oneOff = tx("2026-02-20", { amount: 30000, amountMain: 30000 });
      const [suggestion] = find([tx("2026-01-10"), tx("2026-02-10"), oneOff, tx("2026-03-10")]);
      expect(suggestion.transactions.map(({ transaction }) => transaction.id)).not.toContain(oneOff.id);
      expect(suggestion.pattern).toMatchObject({ frequency: "monthly", day: 10 });
    });

    it("keeps amounts within ±15% and marks them as varying, with the median amount", () => {
      const [suggestion] = find([
        tx("2026-01-10", { amount: 10000, amountMain: 10000 }),
        tx("2026-02-10", { amount: 11500, amountMain: 11500 }),
        tx("2026-03-10", { amount: 9000, amountMain: 9000 }),
      ]);
      expect(suggestion).toMatchObject({ amount: 10000, amountMain: 10000, amountsVary: true });
    });

    it("suggests nothing when the amount filter leaves fewer than three", () => {
      expect(
        find([tx("2026-01-10"), tx("2026-02-10", { amount: 9000, amountMain: 9000 }), tx("2026-03-10", { amountMain: 20000 })]),
      ).toEqual([]);
    });

    it("gives the median in the original and the main currency", () => {
      const eur = (date: string, amount: number) => tx(date, { currency: "EUR", amount, amountMain: amount * 4 });
      const [suggestion] = find([eur("2026-01-10", 1000), eur("2026-02-10", 1100), eur("2026-03-10", 1050)]);
      expect(suggestion).toMatchObject({ amount: 1050, currency: "EUR", amountMain: 4200 });
    });
  });

  describe("grouping", () => {
    it("groups by counterparty account number even when the payee differs", () => {
      const [suggestion, ...rest] = find([
        tx("2026-01-10", { payee: "ORANGE POLSKA 01/2026", counterpartyAccount: "123" }),
        tx("2026-02-10", { payee: "Orange faktura", counterpartyAccount: "123" }),
        tx("2026-03-10", { payee: "Orange", counterpartyAccount: "123" }),
      ]);
      expect(rest).toEqual([]);
      expect(suggestion).toMatchObject({ key: "acc|expense|account:123", counterparty: "Orange" });
    });

    it("groups payees without an account number regardless of case, trailing digits and spaces", () => {
      expect(
        keys([tx("2026-01-10", { payee: "NETFLIX.COM 123" }), tx("2026-02-10", { payee: "Netflix.com 456 " }), tx("2026-03-10", { payee: " netflix.com" })]),
      ).toEqual(["acc|expense|payee:netflix.com"]);
    });

    it("does not mix different payees", () => {
      expect(find([tx("2026-01-10", { payee: "Netflix" }), tx("2026-02-10", { payee: "Spotify" }), tx("2026-03-10")])).toEqual([]);
    });

    it("ignores the category", () => {
      expect(keys([tx("2026-01-10", { categoryId: "a" }), tx("2026-02-10", { categoryId: null }), tx("2026-03-10")])).toHaveLength(1);
    });

    it("keeps expenses and income apart", () => {
      expect(
        find([tx("2026-01-10"), tx("2026-02-10", { type: "income" }), tx("2026-03-10"), tx("2026-04-10", { type: "income" })]),
      ).toEqual([]);
    });

    it("checks each account on its own", () => {
      expect(
        find([tx("2026-01-10"), tx("2026-02-10", { accountId: "acc2" }), tx("2026-03-10"), tx("2026-04-10", { accountId: "acc2" })]),
      ).toEqual([]);
    });
  });

  describe("exclusions", () => {
    const monthly = (overrides: Partial<BudgetTransaction> = {}) =>
      ["2026-01-10", "2026-02-10", "2026-03-10"].map((date) => tx(date, overrides));

    it("ignores excluded transactions", () => {
      const [first, ...others] = monthly();
      expect(find([{ ...first, excluded: true }, ...others])).toEqual([]);
    });

    it("ignores hidden accounts", () => {
      expect(find(monthly(), { accounts: [account("acc", true)] })).toEqual([]);
    });

    it("ignores transactions already matched to a recurring transaction", () => {
      const transactions = monthly();
      const recurring: BudgetRecurring = {
        id: "rec",
        accountId: "acc",
        type: "expense",
        payee: "Netflix",
        categoryId: "subscriptions",
        amount: 5000,
        currency: "PLN",
        amountMain: 5000,
        rule: { pattern: { frequency: "monthly", interval: 1, day: 10 }, start: "2026-01-10", end: { type: "never" } },
        occurrences: {
          "2026-01-10": { transactionId: transactions[0].id, date: "2026-01-10", amount: 5000, amountMain: 5000 },
        },
        createdAt: 0,
      };
      expect(find(transactions, { recurring: [recurring] })).toEqual([]);
    });

    it("leaves out dismissed keys", () => {
      expect(find(monthly(), { dismissedKeys: ["acc|expense|payee:netflix"] })).toEqual([]);
    });

    it("ignores payees that are only digits and spaces", () => {
      expect(find(monthly({ payee: "12345 " }))).toEqual([]);
    });
  });

  describe("import preview", () => {
    const fileRow = (rowNumber: number, date: string, status: ImportPreviewRow["status"] = "new"): ImportPreviewRow => ({
      status,
      rowNumber,
      transaction: tx(date, { id: `row-${rowNumber}` }),
    });

    it("finds a pattern across the history and the file's new rows, answering the newest file row", () => {
      const [suggestion] = find([tx("2026-01-10")], {
        fileRows: [fileRow(3, "2026-03-10"), fileRow(2, "2026-02-10")],
      });
      expect(suggestion.transactions).toHaveLength(3);
      expect(suggestion.newestFileRowNumber).toBe(3);
    });

    it("answers no file row when the file only repeats the history", () => {
      const history = [tx("2026-01-10"), tx("2026-02-10"), tx("2026-03-10")];
      const [suggestion] = find(history, { fileRows: [fileRow(2, "2026-03-10", "duplicate")] });
      expect(suggestion.transactions).toHaveLength(3);
      expect(suggestion.newestFileRowNumber).toBeNull();
    });

    it("never answers a pending or duplicate row, even when it is the newest", () => {
      const [suggestion] = find([tx("2026-01-10"), tx("2026-02-10")], {
        fileRows: [fileRow(4, "2026-04-10", "pending"), fileRow(5, "2026-04-10", "duplicate"), fileRow(3, "2026-03-10")],
      });
      expect(suggestion.newestFileRowNumber).toBe(3);
    });

    it("does not count pending rows as evidence", () => {
      expect(find([tx("2026-01-10"), tx("2026-02-10")], { fileRows: [fileRow(3, "2026-03-10", "pending")] })).toEqual([]);
    });
  });

  it("lists the suggestion with the newest transaction first", () => {
    const spotify = ["2026-01-20", "2026-02-20", "2026-03-20"].map((date) => tx(date, { payee: "Spotify" }));
    expect(keys([tx("2026-01-10"), tx("2026-02-10"), tx("2026-03-10"), ...spotify])).toEqual([
      "acc|expense|payee:spotify",
      "acc|expense|payee:netflix",
    ]);
  });
});

describe("recurringFromGroup", () => {
  const monthly10: RepeatRuleInput = { pattern: { frequency: "monthly", interval: 1, day: 10 }, end: { type: "never" } };
  const made = (transactions: BudgetTransaction[], rule: RepeatRuleInput = monthly10) =>
    recurringFromGroup(transactions, rule, { id: "r1", createdAt: 1 });

  it("starts on the oldest transaction and stores every transaction as a manual occurrence at its nearest due date", () => {
    const oldest = tx("2026-01-08", { amount: 4900, amountMain: 4900, categoryId: "old" });
    const middle = tx("2026-02-11", { categoryId: "old" });
    const newest = tx("2026-03-10", { payee: "NETFLIX.COM", categoryId: "subscriptions" });

    expect(made([newest, oldest, middle])).toEqual({
      id: "r1",
      accountId: "acc",
      type: "expense",
      payee: "NETFLIX.COM",
      categoryId: "subscriptions",
      amount: 4900,
      currency: "PLN",
      amountMain: 4900,
      rule: { ...monthly10, start: "2026-01-08" },
      occurrences: {
        "2026-01-10": { transactionId: oldest.id, date: oldest.date, amount: 4900, amountMain: 4900, manual: true },
        "2026-02-10": { transactionId: middle.id, date: middle.date, amount: 5000, amountMain: 5000, manual: true },
        "2026-03-10": { transactionId: newest.id, date: newest.date, amount: 5000, amountMain: 5000, manual: true },
      },
      createdAt: 1,
    });
  });

  it("starts on the oldest transaction's due date when it was paid late", () => {
    const recurring = made([tx("2026-01-12"), tx("2026-02-10"), tx("2026-03-10")]);

    expect(recurring.rule.start).toBe("2026-01-10");
    expect(Object.keys(recurring.occurrences)).toEqual(["2026-01-10", "2026-02-10", "2026-03-10"]);
  });

  it("follows an edited rule and leaves out a transaction with no occurrence of its own", () => {
    const weekly: RepeatRuleInput = { pattern: { frequency: "weekly", interval: 1, weekdays: [1] }, end: { type: "never" } };
    // Mondays 2026-03-02 and 2026-03-09 are taken; the Sunday between them has no free Monday within 7 days
    const transactions = [tx("2026-03-02"), tx("2026-03-09"), tx("2026-03-08")];
    const recurring = made(transactions, weekly);

    expect(Object.values(recurring.occurrences).map(({ transactionId }) => transactionId)).toEqual([
      transactions[0].id,
      transactions[1].id,
    ]);
  });

  it("fails when the oldest transaction gets no occurrence within 7 days", () => {
    const yearly: RepeatRuleInput = { pattern: { frequency: "yearly", interval: 1, month: 6, day: 1 }, end: { type: "never" } };
    expect(() => made([tx("2026-01-10"), tx("2026-02-10"), tx("2026-06-02")], yearly)).toThrow(
      "planning:errors.budget.recurringFirstTooFar",
    );
  });

  it("fails when the rule ends before its first occurrence", () => {
    const ended: RepeatRuleInput = { pattern: monthly10.pattern, end: { type: "until", date: "2026-01-09" } };
    expect(() => made([tx("2026-01-10")], ended)).toThrow("planning:errors.budget.recurringNoOccurrence");
  });
});
