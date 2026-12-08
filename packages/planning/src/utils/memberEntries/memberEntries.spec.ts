import { describe, expect, it } from "vitest";
import type { BudgetRecurring, BudgetTransaction, StoredBudgetRecurring, StoredBudgetTransaction } from "../../api/budget";
import {
  needsGuess,
  recurringNeedsGuess,
  recurringSource,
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
  const { categoryId: _c, confirmed: _f, excluded: _e, splitOffs: _s, ...rest } = transaction(overrides);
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

const readItem = (stored: StoredBudgetTransaction, uid: string) => ({ stored, resolved: resolveTransaction(stored, viewer(uid)) });

describe("resolveTransaction", () => {
  it("gives each member their own category, confirmation and exclusion", () => {
    expect(resolveTransaction(shared(), viewer(OWNER))).toEqual(transaction());
    expect(resolveTransaction(shared(), viewer(PARTNER))).toEqual(
      transaction({ categoryId: "partner-groceries", confirmed: false, excluded: true }),
    );
  });

  it("fills a missing entry with the viewer's rule guess, unconfirmed and counted", () => {
    expect(resolveTransaction(shared(), viewer("newcomer"))).toEqual(
      transaction({ categoryId: "guessed", confirmed: false, excluded: false }),
    );
  });

  it("excludes a linked refund and refund split-offs for every member", () => {
    const refundOf = { transactionId: "p1", accountId: "a1", month: "2026-11", splitOffId: "s1" };
    expect(resolveTransaction(shared({ refundOf }), viewer("newcomer")).excluded).toBe(true);

    const refundSplitOff = {
      id: "s1",
      amount: 200,
      note: "",
      refund: { transactionId: "r1", accountId: "a1", month: "2026-11" },
      members: { [OWNER]: { categoryId: "cat-food", excluded: true } },
    };
    expect(resolveTransaction({ ...shared(), splitOffs: [refundSplitOff] }, viewer(PARTNER)).splitOffs).toEqual([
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
    expect(resolveTransaction(stored, viewer(OWNER)).splitOffs).toEqual([
      { id: "s1", amount: 300, note: "Gift", categoryId: "cat-gifts", excluded: false },
    ]);
    expect(resolveTransaction(stored, viewer(PARTNER)).splitOffs).toEqual([
      { id: "s1", amount: 300, note: "Gift", categoryId: "partner-presents", excluded: true },
    ]);
  });
});

describe("storeTransaction", () => {
  it("stores a new transaction with the writer's entry only, on a private account too", () => {
    const { categoryId: _c, confirmed: _f, excluded: _e, ...fields } = transaction();
    expect(storeTransaction(transaction(), undefined, OWNER)).toEqual({
      ...fields,
      members: { [OWNER]: { categoryId: "cat-food", confirmed: true, excluded: false } },
    });
  });

  it("writes only the viewer's own entry", () => {
    const edited = transaction({ categoryId: "partner-food", confirmed: true, excluded: false, payee: "Grocer" });
    const stored = storeTransaction(edited, readItem(shared(), PARTNER), PARTNER);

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
    expect(storeTransaction(read.resolved, read, "newcomer")).toEqual(shared());
    expect(storeTransaction({ ...read.resolved, confirmed: true }, read, "newcomer")).toMatchObject({
      members: { newcomer: { categoryId: "guessed", confirmed: true, excluded: false } },
    });
  });

  it("stores split-offs per member, keeping the other members' entries", () => {
    const splitOff = { id: "s1", amount: 300, note: "Gift", members: { [OWNER]: { categoryId: "cat-gifts", excluded: false } } };
    const read = readItem({ ...shared(), splitOffs: [splitOff] }, PARTNER);
    const edited = { ...read.resolved, splitOffs: [{ id: "s1", amount: 300, note: "Gift", categoryId: "partner-presents", excluded: false }] };

    expect(storeTransaction(edited, read, PARTNER).splitOffs).toEqual([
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

    const edited = storeTransaction({ ...read.resolved, categoryId: "newcomer-refunds" }, read, "newcomer");
    expect(edited).toMatchObject({ members: { newcomer: { categoryId: "newcomer-refunds", excluded: false } } });

    // The owner unlinks (`releaseRefund`: no link, not excluded): the newcomer counts it again too
    const { refundOf: _link, ...released } = resolveTransaction(edited, viewer(OWNER));
    const unlinked = storeTransaction({ ...released, excluded: false }, readItem(edited, OWNER), OWNER);
    expect(resolveTransaction(unlinked, viewer("newcomer")).excluded).toBe(false);
  });

  it("round-trips: what a member stores reads back the same for them", () => {
    const stored = storeTransaction(transaction({ categoryId: "partner-food" }), undefined, PARTNER);
    expect(resolveTransaction(stored, viewer(PARTNER))).toEqual(transaction({ categoryId: "partner-food" }));
    expect(resolveTransaction(stored, viewer(OWNER)).categoryId).toBe("guessed");
  });
});

describe("needsGuess", () => {
  it("is true only when the viewer lacks an entry on the transaction or one of its split-offs", () => {
    expect(needsGuess([shared()], PARTNER)).toBe(false);
    expect(needsGuess([shared()], "newcomer")).toBe(true);
    const splitOff = { id: "s1", amount: 1, note: "", members: { [OWNER]: { categoryId: null, excluded: false } } };
    expect(needsGuess([{ ...shared(), splitOffs: [splitOff] }], PARTNER)).toBe(true);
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
  const { categoryId: _categoryId, occurrences: _occurrences, ...fields } = recurring;
  const stored: StoredBudgetRecurring = { ...fields, members: { [OWNER]: { categoryId: "cat-rent", occurrences: paid } } };

  it("resolves the category and matches per member; a missing entry gets the viewer's guess and no matches", () => {
    expect(resolveRecurring(stored, viewer(OWNER))).toEqual(recurring);
    expect(resolveRecurring(stored, viewer(PARTNER))).toEqual({ ...recurring, categoryId: "guessed", occurrences: {} });
    expect(recurringNeedsGuess([stored], PARTNER)).toBe(true);
    expect(recurringNeedsGuess([stored], OWNER)).toBe(false);
  });

  it("stores only the viewer's own category and matches", () => {
    const read = { stored, resolved: resolveRecurring(stored, viewer(PARTNER)) };
    expect(storeRecurring(read.resolved, read, PARTNER)).toEqual(stored);
    const partnerPaid = { "2026-11-10": { transactionId: "t2", date: "2026-11-11", amount: 2000, amountMain: 2000 } };
    expect(storeRecurring({ ...read.resolved, categoryId: "partner-rent", occurrences: partnerPaid }, read, PARTNER)).toEqual({
      ...fields,
      members: {
        [OWNER]: { categoryId: "cat-rent", occurrences: paid },
        [PARTNER]: { categoryId: "partner-rent", occurrences: partnerPaid },
      },
    });
    expect(storeRecurring(recurring, undefined, OWNER)).toEqual(stored);
  });

  it("excludes per member: only the viewer's own entry carries it (#264)", () => {
    const read = { stored, resolved: resolveRecurring(stored, viewer(OWNER)) };
    const excluded = storeRecurring({ ...read.resolved, excluded: true }, read, OWNER);

    expect(excluded.members[OWNER]).toEqual({ categoryId: "cat-rent", occurrences: paid, excluded: true });
    expect(resolveRecurring(excluded, viewer(OWNER)).excluded).toBe(true);
    expect(resolveRecurring(excluded, viewer(PARTNER)).excluded).toBeUndefined();
    // Included again: the entry goes back to its old shape
    expect(storeRecurring(recurring, { stored: excluded, resolved: resolveRecurring(excluded, viewer(OWNER)) }, OWNER)).toEqual(
      stored,
    );
  });

  it("gives a viewer without an entry the source transaction: another member's match of the first occurrence (#326)", () => {
    expect(recurringSource(stored, PARTNER)).toEqual(paid["2026-11-10"]);
    // The viewer's own entry needs no source
    expect(recurringSource(stored, OWNER)).toBeUndefined();
    // Nobody matched the first occurrence (only a later one): no source, the guess stays
    const later = { "2026-12-10": { transactionId: "t3", date: "2026-12-10", amount: 2000, amountMain: 2000 } };
    expect(recurringSource({ ...fields, members: { [OWNER]: { categoryId: "cat-rent", occurrences: later } } }, PARTNER)).toBeUndefined();
  });
});

describe("withoutMember", () => {
  it("drops the member's entries from every transaction and split-off, keeping the others'", () => {
    const stored: StoredBudgetTransaction = {
      ...shared(),
      splitOffs: [
        {
          id: "s1",
          amount: 500,
          note: "",
          members: { [OWNER]: { categoryId: "cat-food", excluded: false }, [PARTNER]: { categoryId: "p", excluded: true } },
        },
      ],
    };

    const [stripped] = withoutMemberMonth({ transactions: [stored] }, PARTNER).transactions;

    expect(stripped).toMatchObject({
      members: { [OWNER]: { categoryId: "cat-food", confirmed: true, excluded: false } },
      splitOffs: [{ id: "s1", members: { [OWNER]: { categoryId: "cat-food", excluded: false } } }],
    });
    expect(stripped).not.toHaveProperty(`members.${PARTNER}`);
    expect(stripped.splitOffs?.[0]).not.toHaveProperty(`members.${PARTNER}`);
  });

  it("drops the member's recurring entries and dismissed suggestion keys", () => {
    const paid = { "2026-11-10": { transactionId: "t1", date: "2026-11-10", amount: 2000, amountMain: 2000 } };
    const base: Omit<StoredBudgetRecurring, "members"> = {
      id: "r1",
      type: "expense",
      payee: "Landlord",
      amount: 2000,
      currency: "PLN",
      amountMain: 2000,
      rule: { pattern: { frequency: "monthly", interval: 1, day: 10 }, start: "2026-11-10", end: { type: "never" } },
      createdAt: 1,
    };
    const perMember: StoredBudgetRecurring = {
      ...base,
      members: { [OWNER]: { categoryId: "cat-rent", occurrences: {} }, [PARTNER]: { categoryId: "p", occurrences: paid } },
    };

    expect(
      withoutMemberRecurring(
        { recurring: [perMember], memberDismissedKeys: { [OWNER]: ["owner-key"], [PARTNER]: ["partner-key"] } },
        PARTNER,
      ),
    ).toEqual({
      recurring: [{ ...base, members: { [OWNER]: { categoryId: "cat-rent", occurrences: {} } } }],
      memberDismissedKeys: { [OWNER]: ["owner-key"] },
    });
  });
});
