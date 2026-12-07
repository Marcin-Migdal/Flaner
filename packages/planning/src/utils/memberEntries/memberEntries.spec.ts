import { describe, expect, it } from "vitest";
import type { BudgetRecurring, BudgetTransaction, StoredBudgetRecurring, StoredBudgetTransaction } from "../../api/budget";
import {
  needsGuess,
  recurringNeedsGuess,
  resolveRecurring,
  resolveTransaction,
  storeRecurring,
  storeTransaction,
  withoutMemberMonth,
  withoutMemberRecurring,
  type BudgetViewer,
} from "./memberEntries";

const OWNER = "owner";
const PARTNER = "partner";

type Resolved = Omit<BudgetTransaction, "accountId">;

const transaction = (overrides: Partial<Resolved> = {}): Resolved => ({
  id: "t1",
  date: "2026-11-14",
  type: "expense",
  amount: 1000,
  currency: "PLN",
  amountMain: 1000,
  rate: 1,
  rateDate: "2026-11-14",
  rateOverridden: false,
  payee: "Grocery Shop",
  description: "",
  categoryId: "cat-food",
  confirmed: true,
  excluded: false,
  ...overrides,
});

const shared = (overrides: Partial<Resolved> = {}): StoredBudgetTransaction => {
  const { categoryId: _c, confirmed: _f, excluded: _e, ...rest } = transaction(overrides);
  return {
    ...rest,
    members: {
      [OWNER]: { categoryId: "cat-food", confirmed: true, excluded: false },
      [PARTNER]: { categoryId: "partner-groceries", confirmed: false, excluded: true },
    },
  };
};

// The viewer's own rules guess "guessed" for every payee
const viewer = (uid: string): BudgetViewer => ({ uid, guess: () => "guessed" });

const readItem = (stored: StoredBudgetTransaction, uid: string) => ({
  stored,
  resolved: resolveTransaction(stored, viewer(uid), OWNER),
  legacyOwner: OWNER,
});

describe("resolveTransaction", () => {
  it("reads a private (legacy-shaped) transaction as stored", () => {
    expect(resolveTransaction(transaction(), viewer(OWNER), OWNER)).toEqual(transaction());
  });

  it("gives each member their own category, confirmation and exclusion", () => {
    expect(resolveTransaction(shared(), viewer(OWNER), OWNER)).toEqual(transaction());
    expect(resolveTransaction(shared(), viewer(PARTNER), OWNER)).toEqual(
      transaction({ categoryId: "partner-groceries", confirmed: false, excluded: true }),
    );
  });

  it("fills a missing entry with the viewer's rule guess, unconfirmed and counted", () => {
    expect(resolveTransaction(shared(), viewer("newcomer"), OWNER)).toEqual(
      transaction({ categoryId: "guessed", confirmed: false, excluded: false }),
    );
    // A legacy-shaped transaction belongs to the legacy owner only: another member never sees that category
    expect(resolveTransaction(transaction(), viewer(PARTNER), OWNER)).toEqual(
      transaction({ categoryId: "guessed", confirmed: false }),
    );
  });

  it("excludes a linked refund and refund split-offs for every member", () => {
    const refundOf = { transactionId: "p1", accountId: "a1", month: "2026-11", splitOffId: "s1" };
    expect(resolveTransaction(shared({ refundOf }), viewer("newcomer"), OWNER).excluded).toBe(true);

    const refundSplitOff = {
      id: "s1",
      amount: 200,
      note: "",
      refund: { transactionId: "r1", accountId: "a1", month: "2026-11" },
      members: { [OWNER]: { categoryId: "cat-food", excluded: true } },
    };
    expect(resolveTransaction({ ...shared(), splitOffs: [refundSplitOff] }, viewer(PARTNER), OWNER).splitOffs).toEqual([
      { id: "s1", amount: 200, note: "", refund: refundSplitOff.refund, categoryId: "guessed", excluded: true },
    ]);
  });

  it("resolves split-offs per member", () => {
    const splitOff = {
      id: "s1",
      amount: 300,
      note: "Gift",
      members: {
        [OWNER]: { categoryId: "cat-gifts", excluded: false },
        [PARTNER]: { categoryId: "partner-presents", excluded: true },
      },
    };
    const stored = { ...shared(), splitOffs: [splitOff] };
    expect(resolveTransaction(stored, viewer(OWNER), OWNER).splitOffs).toEqual([
      { id: "s1", amount: 300, note: "Gift", categoryId: "cat-gifts", excluded: false },
    ]);
    expect(resolveTransaction(stored, viewer(PARTNER), OWNER).splitOffs).toEqual([
      { id: "s1", amount: 300, note: "Gift", categoryId: "partner-presents", excluded: true },
    ]);
  });
});

describe("storeTransaction", () => {
  it("stores a private account's transaction in today's shape", () => {
    expect(storeTransaction(transaction(), undefined, OWNER, false)).toEqual(transaction());
  });

  it("writes only the viewer's own entry on a shared account", () => {
    const edited = transaction({ categoryId: "partner-food", confirmed: true, excluded: false, payee: "Grocer" });
    const stored = storeTransaction(edited, readItem(shared(), PARTNER), PARTNER, true);

    expect(stored).not.toHaveProperty("categoryId");
    expect(stored).toMatchObject({
      payee: "Grocer",
      members: {
        [OWNER]: { categoryId: "cat-food", confirmed: true, excluded: false },
        [PARTNER]: { categoryId: "partner-food", confirmed: true, excluded: false },
      },
    });
  });

  it("keeps a rule guess in memory: no entry is written for an untouched transaction", () => {
    const read = readItem(shared(), "newcomer");
    expect(storeTransaction(read.resolved, read, "newcomer", true)).toEqual(shared());
    expect(storeTransaction({ ...read.resolved, confirmed: true }, read, "newcomer", true)).toMatchObject({
      members: { newcomer: { categoryId: "guessed", confirmed: true, excluded: false } },
    });
  });

  it("moves a legacy-shaped transaction's fields to the legacy owner's entry when the account is shared", () => {
    const read = readItem(transaction(), PARTNER);
    expect(storeTransaction({ ...read.resolved, categoryId: "partner-food" }, read, PARTNER, true)).toMatchObject({
      members: {
        [OWNER]: { categoryId: "cat-food", confirmed: true, excluded: false },
        [PARTNER]: { categoryId: "partner-food", confirmed: false, excluded: false },
      },
    });
  });

  it("stores split-offs per member, keeping the other members' entries", () => {
    const splitOff = { id: "s1", amount: 300, note: "Gift", members: { [OWNER]: { categoryId: "cat-gifts", excluded: false } } };
    const read = readItem({ ...shared(), splitOffs: [splitOff] }, PARTNER);
    const edited = { ...read.resolved, splitOffs: [{ id: "s1", amount: 300, note: "Gift", categoryId: "partner-presents", excluded: false }] };

    expect(storeTransaction(edited, read, PARTNER, true).splitOffs).toEqual([
      {
        id: "s1",
        amount: 300,
        note: "Gift",
        members: {
          [OWNER]: { categoryId: "cat-gifts", excluded: false },
          [PARTNER]: { categoryId: "partner-presents", excluded: false },
        },
      },
    ]);
  });

  it("never stores a link's exclusion in a member's entry, so an unlink counts the refund again for everyone", () => {
    const refundOf = { transactionId: "p1", accountId: "a1", month: "2026-11", splitOffId: "s1" };
    const read = readItem(shared({ refundOf }), "newcomer");
    expect(read.resolved.excluded).toBe(true);

    const edited = storeTransaction({ ...read.resolved, categoryId: "newcomer-refunds" }, read, "newcomer", true);
    expect(edited).toMatchObject({ members: { newcomer: { categoryId: "newcomer-refunds", excluded: false } } });

    // The owner unlinks (`releaseRefund`: no link, not excluded): the newcomer counts it again too
    const { refundOf: _link, ...released } = resolveTransaction(edited, viewer(OWNER), OWNER);
    const unlinked = storeTransaction({ ...released, excluded: false }, readItem(edited, OWNER), OWNER, true);
    expect(resolveTransaction(unlinked, viewer("newcomer"), OWNER).excluded).toBe(false);
  });

  it("round-trips: what a member stores reads back the same for them", () => {
    const stored = storeTransaction(transaction({ categoryId: "partner-food" }), undefined, PARTNER, true);
    expect(resolveTransaction(stored, viewer(PARTNER), OWNER)).toEqual(transaction({ categoryId: "partner-food" }));
    expect(resolveTransaction(stored, viewer(OWNER), OWNER).categoryId).toBe("guessed");
  });
});

describe("needsGuess", () => {
  it("is true only when the viewer lacks an entry on the transaction or one of its split-offs", () => {
    expect(needsGuess([transaction()], OWNER, OWNER)).toBe(false);
    expect(needsGuess([shared()], PARTNER, OWNER)).toBe(false);
    expect(needsGuess([shared()], "newcomer", OWNER)).toBe(true);
    const splitOff = { id: "s1", amount: 1, note: "", members: { [OWNER]: { categoryId: null, excluded: false } } };
    expect(needsGuess([{ ...shared(), splitOffs: [splitOff] }], PARTNER, OWNER)).toBe(true);
  });
});

describe("recurring transactions", () => {
  const paid = { "2026-11-10": { transactionId: "t1", date: "2026-11-10", amount: 2000, amountMain: 2000 } };
  const recurring: Omit<BudgetRecurring, "accountId"> = {
    id: "r1",
    type: "expense",
    payee: "Landlord",
    categoryId: "cat-rent",
    amount: 2000,
    currency: "PLN",
    amountMain: 2000,
    rule: { pattern: { frequency: "monthly", interval: 1, day: 10 }, start: "2026-11-10", end: { type: "never" } },
    occurrences: paid,
    createdAt: 1,
  };
  const { categoryId: _categoryId, occurrences: _occurrences, ...shared } = recurring;
  const sharedRecurring: StoredBudgetRecurring = { ...shared, members: { [OWNER]: { categoryId: "cat-rent", occurrences: paid } } };

  it("resolves the category and matches per member; a missing entry gets the viewer's guess and no matches", () => {
    expect(resolveRecurring(recurring, viewer(OWNER), OWNER)).toEqual(recurring);
    expect(resolveRecurring(sharedRecurring, viewer(OWNER), OWNER)).toEqual(recurring);
    expect(resolveRecurring(sharedRecurring, viewer(PARTNER), OWNER)).toEqual({ ...recurring, categoryId: "guessed", occurrences: {} });
    expect(recurringNeedsGuess([sharedRecurring], PARTNER, OWNER)).toBe(true);
    expect(recurringNeedsGuess([sharedRecurring], OWNER, OWNER)).toBe(false);
  });

  it("stores only the viewer's own category and matches on a shared account, today's shape on a private one", () => {
    const read = { stored: sharedRecurring, resolved: resolveRecurring(sharedRecurring, viewer(PARTNER), OWNER), legacyOwner: OWNER };
    expect(storeRecurring(read.resolved, read, PARTNER, true)).toEqual(sharedRecurring);
    const partnerPaid = { "2026-11-10": { transactionId: "t2", date: "2026-11-11", amount: 2000, amountMain: 2000 } };
    expect(storeRecurring({ ...read.resolved, categoryId: "partner-rent", occurrences: partnerPaid }, read, PARTNER, true)).toEqual({
      ...shared,
      members: {
        [OWNER]: { categoryId: "cat-rent", occurrences: paid },
        [PARTNER]: { categoryId: "partner-rent", occurrences: partnerPaid },
      },
    });
    expect(storeRecurring(recurring, undefined, OWNER, false)).toEqual(recurring);
  });
});

describe("withoutMember", () => {
  const splitOff = { id: "s1", amount: 500, amountMain: 500, note: "", categoryId: "cat-food", excluded: false };

  it("drops the member's entries from every transaction and split-off, keeping the others'", () => {
    const stored: StoredBudgetTransaction = {
      ...shared(),
      splitOffs: [{ ...splitOff, members: { [OWNER]: { categoryId: "cat-food", excluded: false }, [PARTNER]: { categoryId: "p", excluded: true } } }],
    };

    const [stripped] = withoutMemberMonth({ transactions: [stored] }, PARTNER, OWNER).transactions;

    expect(stripped).toMatchObject({
      members: { [OWNER]: { categoryId: "cat-food", confirmed: true, excluded: false } },
      splitOffs: [{ id: "s1", members: { [OWNER]: { categoryId: "cat-food", excluded: false } } }],
    });
    expect(stripped).not.toHaveProperty(`members.${PARTNER}`);
    expect(stripped.splitOffs?.[0]).not.toHaveProperty(`members.${PARTNER}`);
  });

  it("keeps a legacy-shaped transaction for its legacy owner, and drops it when the legacy owner goes", () => {
    const legacy: StoredBudgetTransaction = { ...transaction(), splitOffs: [splitOff] };

    const [kept] = withoutMemberMonth({ transactions: [legacy] }, PARTNER, OWNER).transactions;
    expect(resolveTransaction(kept, viewer(OWNER), PARTNER)).toEqual(resolveTransaction(legacy, viewer(OWNER), OWNER));

    const [dropped] = withoutMemberMonth({ transactions: [legacy] }, OWNER, OWNER).transactions;
    expect(dropped).toMatchObject({ members: {}, splitOffs: [{ id: "s1", members: {} }] });
    expect(dropped).not.toHaveProperty("categoryId");
  });

  it("drops the member's recurring entries and dismissed suggestion keys", () => {
    const paid = { "2026-11-10": { transactionId: "t1", date: "2026-11-10", amount: 2000, amountMain: 2000 } };
    const base: Omit<StoredBudgetRecurring, "categoryId" | "occurrences" | "unlinked" | "members"> = {
      id: "r1",
      type: "expense",
      payee: "Landlord",
      amount: 2000,
      currency: "PLN",
      amountMain: 2000,
      rule: { pattern: { frequency: "monthly", interval: 1, day: 10 }, start: "2026-11-10", end: { type: "never" } },
      createdAt: 1,
    };
    const legacy: StoredBudgetRecurring = { ...base, categoryId: "cat-rent", occurrences: paid };
    const perMember: StoredBudgetRecurring = {
      ...base,
      id: "r2",
      members: { [OWNER]: { categoryId: "cat-rent", occurrences: {} }, [PARTNER]: { categoryId: "p", occurrences: paid } },
    };

    expect(
      withoutMemberRecurring(
        { recurring: [legacy, perMember], dismissedKeys: ["owner-key"], memberDismissedKeys: { [PARTNER]: ["partner-key"] } },
        PARTNER,
        OWNER,
      ),
    ).toEqual({
      recurring: [
        { ...base, members: { [OWNER]: { categoryId: "cat-rent", occurrences: paid } } },
        { ...base, id: "r2", members: { [OWNER]: { categoryId: "cat-rent", occurrences: {} } } },
      ],
      memberDismissedKeys: { [OWNER]: ["owner-key"] },
    });
  });
});
