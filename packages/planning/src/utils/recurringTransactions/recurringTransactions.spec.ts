import type { BudgetRecurring, BudgetTransaction } from "../../api/budget";
import {
  expectedAmount,
  monthAmountMain,
  monthStatus,
  newMatchesToExclude,
  nextDueDate,
  overdueSince,
  recurringForMissingAmount,
  recurringOccurrences,
  rematchRecurring,
  sameRecurring,
  syncMonths,
  syncRecurringEntries,
  syncWindow,
} from "./recurringTransactions";

const transaction = (id: string, date: string, overrides: Partial<BudgetTransaction> = {}): BudgetTransaction => ({
  id,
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

// Monthly on the 10th from January 2026
const recurring = (overrides: Partial<BudgetRecurring> = {}): BudgetRecurring => ({
  id: "rec",
  accountId: "acc",
  type: "expense",
  payee: "Netflix",
  categoryId: "subscriptions",
  amount: 4500,
  currency: "PLN",
  amountMain: 4500,
  rule: { pattern: { frequency: "monthly", interval: 1, day: 10 }, start: "2026-01-10", end: { type: "never" } },
  occurrences: {},
  createdAt: 1,
  ...overrides,
});

const window = { from: "2026-01-01", to: "2026-12-31" };

describe("rematchRecurring", () => {
  it("matches a transaction within ±7 days of the due date, not one further away", () => {
    const [result] = rematchRecurring(
      [recurring()],
      [transaction("in", "2026-02-17"), transaction("out", "2026-03-18")],
      window,
    );

    expect(Object.keys(result.occurrences)).toEqual(["2026-02-10"]);
    expect(result.occurrences["2026-02-10"].transactionId).toBe("in");
  });

  it("needs the same account, direction, payee (any case) and category", () => {
    const [result] = rematchRecurring(
      [recurring()],
      [
        transaction("account", "2026-01-10", { accountId: "other" }),
        transaction("type", "2026-02-10", { type: "income" }),
        transaction("category", "2026-03-10", { categoryId: "food" }),
        transaction("payee", "2026-04-10", { payee: "Spotify" }),
        transaction("case", "2026-05-10", { payee: "  NETFLIX " }),
      ],
      window,
    );

    expect(Object.keys(result.occurrences)).toEqual(["2026-05-10"]);
  });

  it("lets the closest transaction win and skips already matched ones", () => {
    const [result] = rematchRecurring(
      [recurring({ occurrences: { "2026-01-10": { transactionId: "jan", date: "2026-01-10", amount: 1, amountMain: 1 } } })],
      [transaction("far", "2026-03-15"), transaction("close", "2026-03-11"), transaction("jan", "2026-01-10")],
      { from: "2026-03-01", to: "2026-03-31" },
    );

    expect(result.occurrences["2026-03-10"].transactionId).toBe("close");
    expect(result.occurrences["2026-01-10"].transactionId).toBe("jan");
  });

  it("matches across months and never gives one transaction to two occurrences", () => {
    const weekly = recurring({
      rule: { pattern: { frequency: "weekly", interval: 1, weekdays: [1] }, start: "2026-01-05", end: { type: "never" } },
    });
    // Monday 2026-02-02 and 2026-02-09; one payment on Thursday 2026-02-05 is 3 days from the first, 4 from the second
    const [result] = rematchRecurring([weekly], [transaction("thu", "2026-02-05"), transaction("jan", "2026-01-27")], {
      from: "2026-01-26",
      to: "2026-02-09",
    });

    expect(result.occurrences["2026-02-02"].transactionId).toBe("thu");
    expect(result.occurrences["2026-01-26"].transactionId).toBe("jan");
    expect(result.occurrences["2026-02-09"]).toBeUndefined();
  });

  it("drops the match of a deleted or re-dated transaction", () => {
    const matched = recurring({
      occurrences: { "2026-02-10": { transactionId: "feb", date: "2026-02-10", amount: 1, amountMain: 1 } },
    });

    expect(rematchRecurring([matched], [], window)[0].occurrences).toEqual({});
    const [redated] = rematchRecurring([matched], [transaction("feb", "2026-03-05")], window);
    expect(redated.occurrences["2026-02-10"]).toBeUndefined();
    expect(redated.occurrences["2026-03-10"].transactionId).toBe("feb");
  });

  it("keeps a still fitting match from before a rule edit as history", () => {
    const edited = recurring({
      rule: { pattern: { frequency: "monthly", interval: 1, day: 20 }, start: "2026-03-01", end: { type: "never" } },
      occurrences: { "2026-02-10": { transactionId: "feb", date: "2026-02-10", amount: 1, amountMain: 1 } },
    });

    const [result] = rematchRecurring([edited], [transaction("feb", "2026-02-10")], window);

    expect(result.occurrences["2026-02-10"].amount).toBe(5000);
  });

  it("keeps a manual link to a transaction automatic matching would not pick, until it is deleted", () => {
    const linked = recurring({
      occurrences: { "2026-02-10": { transactionId: "far", date: "2026-02-25", amount: 1, amountMain: 1, manual: true } },
    });
    const far = transaction("far", "2026-02-25", { payee: "Other" });
    const near = transaction("near", "2026-02-11");

    const [result] = rematchRecurring([linked], [far, near], window);
    expect(result.occurrences["2026-02-10"]).toEqual({
      transactionId: "far",
      date: "2026-02-25",
      amount: 5000,
      amountMain: 5000,
      manual: true,
    });

    // Its transaction deleted (its date is within the pool): the occurrence goes back to automatic matching
    const [afterDelete] = rematchRecurring([linked], [near], window);
    expect(afterDelete.occurrences["2026-02-10"].transactionId).toBe("near");
    expect(afterDelete.occurrences["2026-02-10"].manual).toBeUndefined();
  });

  it("keeps a manual link dated outside the re-matched range as it is", () => {
    const linked = recurring({
      occurrences: { "2026-02-10": { transactionId: "far", date: "2026-02-27", amount: 1, amountMain: 1, manual: true } },
    });

    const [result] = rematchRecurring([linked], [], { from: "2026-02-01", to: "2026-02-12" });

    expect(result.occurrences["2026-02-10"].transactionId).toBe("far");
  });

  it("never matches a transaction unlinked by hand to that occurrence again", () => {
    const unlinked = recurring({ unlinked: { "2026-02-10": ["wrong"] } });

    const [result] = rematchRecurring(
      [unlinked],
      [transaction("wrong", "2026-02-10"), transaction("other", "2026-02-14")],
      window,
    );

    expect(result.occurrences["2026-02-10"].transactionId).toBe("other");
  });

  it("matches excluded transactions only to an excluded recurring transaction (#264)", () => {
    const pool = [transaction("savings", "2026-02-10", { excluded: true })];

    const [ordinary] = rematchRecurring([recurring()], pool, window);
    const [excluded] = rematchRecurring([recurring({ excluded: true })], pool, window);

    expect(ordinary.occurrences).toEqual({});
    expect(excluded.occurrences["2026-02-10"].transactionId).toBe("savings");
  });

  it("keeps a manual link to an excluded transaction on an excluded recurring transaction (#264)", () => {
    const link = { transactionId: "far", date: "2026-02-25", amount: 1, amountMain: 1, manual: true as const };
    const pool = [transaction("far", "2026-02-25", { excluded: true })];

    const [ordinary] = rematchRecurring([recurring({ occurrences: { "2026-02-10": link } })], pool, window);
    const [excluded] = rematchRecurring([recurring({ excluded: true, occurrences: { "2026-02-10": link } })], pool, window);

    expect(ordinary.occurrences).toEqual({});
    expect(excluded.occurrences["2026-02-10"].transactionId).toBe("far");
  });
});

describe("recurringForMissingAmount", () => {
  const fee = transaction("fee", "2026-03-12", { amount: 0, amountMain: 0 });

  it("finds the recurring transaction a row without an amount belongs to, as matching would", () => {
    expect(recurringForMissingAmount([recurring()], fee)?.id).toBe("rec");
    // Out of the ±7 days of any occurrence, another payee, category or currency: none
    expect(recurringForMissingAmount([recurring()], transaction("x", "2026-03-25", { amount: 0 }))).toBeNull();
    expect(recurringForMissingAmount([recurring({ payee: "Spotify" })], fee)).toBeNull();
    expect(recurringForMissingAmount([recurring({ categoryId: "other" })], fee)).toBeNull();
    expect(recurringForMissingAmount([recurring({ currency: "EUR" })], fee)).toBeNull();
  });
});

describe("newMatchesToExclude", () => {
  const match = (transactionId: string, date: string) => ({ transactionId, date, amount: 1, amountMain: 1 });

  it("lists the transactions that newly match an excluded recurring transaction, not those matched before", () => {
    const before = [recurring({ excluded: true, occurrences: { "2026-01-10": match("jan", "2026-01-10") } })];
    // the re-match moved January's match to another due date: still not new
    const after = [
      recurring({
        excluded: true,
        occurrences: { "2026-01-11": match("jan", "2026-01-10"), "2026-02-10": match("feb", "2026-02-10") },
      }),
    ];

    expect(newMatchesToExclude(before, after)).toEqual([match("feb", "2026-02-10")]);
  });

  it("lists nothing for an ordinary recurring transaction, and every match of a newly added excluded one", () => {
    const ordinary = recurring({ occurrences: { "2026-02-10": match("feb", "2026-02-10") } });
    const added = recurring({ id: "new", excluded: true, occurrences: { "2026-03-10": match("mar", "2026-03-10") } });

    expect(newMatchesToExclude([], [ordinary, added])).toEqual([match("mar", "2026-03-10")]);
  });

  it("lists every match of a recurring transaction that was just excluded, history included", () => {
    const occurrences = { "2026-01-10": match("jan", "2026-01-10"), "2026-02-10": match("feb", "2026-02-10") };

    expect(newMatchesToExclude([recurring({ occurrences })], [recurring({ excluded: true, occurrences })])).toEqual([
      match("jan", "2026-01-10"),
      match("feb", "2026-02-10"),
    ]);
  });
});

describe("recurring statuses", () => {
  const paidFebruary = recurring({
    occurrences: { "2026-02-10": { transactionId: "feb", date: "2026-02-11", amount: 5200, amountMain: 5200 } },
  });

  it("expects the last paid occurrence's amount, else the original amount", () => {
    expect(expectedAmount(recurring())).toEqual({ amount: 4500, amountMain: 4500 });
    expect(expectedAmount(paidFebruary)).toEqual({ amount: 5200, amountMain: 5200 });
  });

  it("gives the month's status: paid, upcoming, overdue, or none", () => {
    expect(monthStatus(paidFebruary, "2026-02", "2026-02-20")).toBe("paid");
    expect(monthStatus(paidFebruary, "2026-03", "2026-03-10")).toBe("upcoming");
    expect(monthStatus(paidFebruary, "2026-03", "2026-03-11")).toBe("overdue");
    expect(monthStatus(paidFebruary, "2025-12", "2026-03-11")).toBeNull();
  });

  it("sums the month at paid amounts and the expected amount for the rest", () => {
    const weekly = recurring({
      rule: { pattern: { frequency: "weekly", interval: 1, weekdays: [1] }, start: "2026-02-02", end: { type: "never" } },
      occurrences: { "2026-02-02": { transactionId: "a", date: "2026-02-02", amount: 1000, amountMain: 1000 } },
    });

    // Four Mondays in February 2026: one paid 1000, three expected at the last paid 1000
    expect(monthAmountMain(weekly, "2026-02", "2026-02-03")).toBe(4000);
  });

  it("gives the first unpaid due date after the last paid one as overdue since", () => {
    expect(overdueSince(paidFebruary, "2026-03-10")).toBeNull();
    expect(overdueSince(paidFebruary, "2026-03-11")).toBe("2026-03-10");
    expect(overdueSince(paidFebruary, "2026-05-01")).toBe("2026-03-10");
    // Nothing paid yet: counted from the start
    expect(overdueSince(recurring(), "2026-01-11")).toBe("2026-01-10");
    expect(overdueSince(recurring(), "2026-01-10")).toBeNull();
  });

  it("finds the next unpaid due date", () => {
    expect(nextDueDate(paidFebruary, "2026-02-01")).toBe("2026-03-10");
    expect(nextDueDate(paidFebruary, "2026-03-11")).toBe("2026-04-10");
  });

  it("lists occurrences newest first with their status and match", () => {
    expect(recurringOccurrences(paidFebruary, { from: "2026-01-01", to: "2026-03-31" }, "2026-03-01")).toEqual([
      { dueDate: "2026-03-10", status: "upcoming", match: undefined },
      { dueDate: "2026-02-10", status: "paid", match: paidFebruary.occurrences["2026-02-10"] },
      { dueDate: "2026-01-10", status: "overdue", match: undefined },
    ]);
  });
});

describe("shared-account sync (#326)", () => {
  const today = "2026-12-08";
  const paid = (date: string, transactionId = date) => ({ transactionId, date, amount: 5000, amountMain: 5000 });

  describe("syncWindow", () => {
    it("runs from the earliest unpaid occurrence to 7 days after today", () => {
      const list = [
        recurring({ occurrences: { "2026-10-10": paid("2026-10-10") } }),
        recurring({ id: "b", rule: { ...recurring().rule, start: "2026-11-01" } }),
      ];
      // a: unpaid since 2026-01-10 (its rule start); b: unpaid since 2026-11-10
      expect(syncWindow(list, today)).toEqual({ from: "2026-01-10", to: "2026-12-15" });
    });

    it("looks back at most 12 months and skips occurrences already paid", () => {
      const old = recurring({ rule: { ...recurring().rule, start: "2024-03-10" } });
      expect(syncWindow([old], today)).toEqual({ from: "2025-12-10", to: "2026-12-15" });

      const upToDate = recurring({
        rule: { ...recurring().rule, start: "2026-11-10" },
        occurrences: { "2026-11-10": paid("2026-11-10") },
      });
      expect(syncWindow([upToDate], today)).toEqual({ from: "2026-12-10", to: "2026-12-15" });
    });

    it("is null when every occurrence up to 7 days ahead is paid (nothing to load)", () => {
      const allPaid = recurring({
        rule: { ...recurring().rule, start: "2026-11-10" },
        occurrences: { "2026-11-10": paid("2026-11-10"), "2026-12-10": paid("2026-12-10") },
      });
      expect(syncWindow([allPaid], today)).toBeNull();
      expect(syncWindow([], today)).toBeNull();
    });
  });

  it("syncMonths covers the window ±7 days", () => {
    expect(syncMonths({ from: "2026-12-10", to: "2026-12-15" })).toEqual(["2026-12"]);
    expect(syncMonths({ from: "2026-11-05", to: "2026-12-28" })).toEqual(["2026-10", "2026-11", "2026-12", "2027-01"]);
  });

  describe("syncRecurringEntries", () => {
    const syncWindowDays = { from: "2026-11-10", to: "2026-12-15" };

    it("gives an entry without the viewer's own the viewer's category of its source transaction, then matches", () => {
      const guessed = recurring({ categoryId: null, rule: { ...recurring().rule, start: "2026-11-10" } });
      const source = transaction("src", "2026-11-10", { categoryId: "my-subscriptions" });
      const later = transaction("later", "2026-12-09", { categoryId: "my-subscriptions" });

      const [result] = syncRecurringEntries([guessed], { rec: toMatchOf(source) }, [source, later], syncWindowDays);

      expect(result.categoryId).toBe("my-subscriptions");
      expect(Object.fromEntries(Object.entries(result.occurrences).map(([due, match]) => [due, match.transactionId]))).toEqual({
        "2026-11-10": "src",
        "2026-12-10": "later",
      });
    });

    it("keeps the guess when the source transaction is not loaded, and never re-matches a hand-unlinked one", () => {
      const guessed = recurring({
        categoryId: "subscriptions",
        rule: { ...recurring().rule, start: "2026-11-10" },
        unlinked: { "2026-12-10": ["later"] },
      });
      const later = transaction("later", "2026-12-09");
      const [result] = syncRecurringEntries([guessed], { rec: paid("2025-01-10", "gone") }, [later], syncWindowDays);

      expect(result.categoryId).toBe("subscriptions");
      expect(result.occurrences).toEqual({});
    });
  });

  it("re-matches each recurring transaction only from its own first unpaid occurrence", () => {
    // Paid in December with a transaction the viewer has since filed elsewhere: stays paid, as another one's old unpaid
    // occurrence widens the account's window
    const upToDate = recurring({
      rule: { ...recurring().rule, start: "2026-12-10" },
      occurrences: { "2026-12-10": paid("2026-12-10", "dec") },
    });
    const behind = recurring({ id: "behind", payee: "Gym", rule: { ...recurring().rule, start: "2026-11-10" } });
    const pool = [transaction("dec", "2026-12-10", { categoryId: "other" })];

    const [result] = syncRecurringEntries([upToDate, behind], {}, pool, { from: "2026-11-10", to: "2026-12-15" });

    expect(result.occurrences).toEqual(upToDate.occurrences);
  });

  it("sameRecurring ignores the order occurrences were matched in", () => {
    const a = recurring({ occurrences: { "2026-01-10": paid("2026-01-10"), "2026-02-10": paid("2026-02-10") } });
    const b = recurring({ occurrences: { "2026-02-10": paid("2026-02-10"), "2026-01-10": paid("2026-01-10") } });
    expect(sameRecurring([a], [b])).toBe(true);
    expect(sameRecurring([a], [recurring()])).toBe(false);
  });
});

const toMatchOf = ({ id, date, amount, amountMain }: BudgetTransaction) => ({ transactionId: id, date, amount, amountMain });
