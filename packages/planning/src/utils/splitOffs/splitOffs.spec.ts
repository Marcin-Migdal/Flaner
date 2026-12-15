import { describe, expect, it } from "vitest";
import type { BudgetSplitOff, BudgetTransaction } from "../../api/budget";
import {
  countedAmountMain,
  isFullyExcluded,
  isRefundLinked,
  ledgerEntries,
  refundAmountFor,
  rankRefundCandidates,
  refundCandidates,
  refundFits,
  refundRoom,
  splitOffAmountMain,
  splitOffsFit,
  splitRest,
  withSplitOff,
  withSplitOffPatch,
  withoutSplitOff,
} from "./splitOffs";

let nextId = 0;
const tx = (overrides: Partial<BudgetTransaction> = {}): BudgetTransaction => ({
  id: `t${++nextId}`,
  accountId: "main",
  date: "2026-11-10",
  type: "expense",
  amount: 10000,
  currency: "PLN",
  amountMain: 10000,
  rate: 1,
  rateDate: "2026-11-10",
  rateOverridden: false,
  payee: "Shop",
  description: "",
  categoryId: "groceries",
  confirmed: true,
  excluded: false,
  ...overrides,
});

const split = (overrides: Partial<BudgetSplitOff>): BudgetSplitOff => ({
  id: `s${++nextId}`,
  amount: 1000,
  categoryId: "home",
  note: "",
  excluded: false,
  ...overrides,
});

describe("split-off amounts", () => {
  it("the rest is the total minus every split-off", () => {
    expect(splitRest(tx({ splitOffs: [split({ amount: 2500 }), split({ amount: 1500, excluded: true })] }))).toBe(6000);
    expect(splitRest(tx())).toBe(10000);
  });

  it("converts a split-off at the transaction's own main-currency ratio", () => {
    const foreign = tx({ amount: 2000, currency: "EUR", amountMain: 8600 });
    expect(splitOffAmountMain(foreign, split({ amount: 500 }))).toBe(2150);
  });

  it("counts the total without excluded split-offs; nothing for an excluded transaction", () => {
    const splitTx = tx({ splitOffs: [split({ amount: 2500 }), split({ amount: 1500, excluded: true })] });
    expect(countedAmountMain(splitTx)).toBe(8500);
    expect(countedAmountMain({ ...splitTx, excluded: true })).toBe(0);
  });
});

describe("ledgerEntries", () => {
  it("is the transaction itself when it has no split-offs", () => {
    const plain = tx();
    expect(ledgerEntries(plain)).toEqual([plain]);
  });

  it("counts the rest under the transaction's category and each split-off under its own, skipping excluded ones", () => {
    const home = split({ amount: 2500, categoryId: "home", note: "Lamp" });
    const refunded = split({ amount: 1500, excluded: true });
    const entries = ledgerEntries(tx({ id: "buy", splitOffs: [home, refunded] }));

    expect(entries.map(({ id, categoryId, amountMain }) => ({ id, categoryId, amountMain }))).toEqual([
      { id: "buy", categoryId: "groceries", amountMain: 6000 },
      { id: `buy/${home.id}`, categoryId: "home", amountMain: 2500 },
    ]);
    expect(entries[1].description).toBe("Lamp");
  });

  it("keeps main-currency entries adding up to the transaction's amount despite rounding", () => {
    const entries = ledgerEntries(tx({ amount: 3, amountMain: 10, splitOffs: [split({ amount: 1 }), split({ amount: 1 })] }));
    expect(entries.reduce((sum, entry) => sum + entry.amountMain, 0)).toBe(10);
  });

  it("is nothing for an excluded transaction", () => {
    expect(ledgerEntries(tx({ excluded: true }))).toEqual([]);
    expect(ledgerEntries(tx({ excluded: true, splitOffs: [split({})] }))).toEqual([]);
  });

  it("is only the other parts of an income whose rest is a linked refund", () => {
    const gift = split({ amount: 3000, categoryId: "gift" });
    const refund = tx({
      type: "income",
      excluded: true,
      refundOf: { transactionId: "buy", accountId: "main", month: "2026-11", splitOffId: "s" },
      splitOffs: [gift, split({ amount: 1000, excluded: true })],
    });

    expect(ledgerEntries(refund).map(({ categoryId, amountMain }) => [categoryId, amountMain])).toEqual([["gift", 3000]]);
    expect(isFullyExcluded(refund)).toBe(false);
    expect(isFullyExcluded({ ...refund, splitOffs: [] })).toBe(true);
    expect(isFullyExcluded(tx({ excluded: true, splitOffs: [gift] }))).toBe(true);
    expect(isFullyExcluded(tx())).toBe(false);
  });
});

describe("refunds", () => {
  it("the room for a refund is the rest of the purchase or the amount of one split-off", () => {
    const lamp = split({ amount: 2500 });
    const purchase = tx({ splitOffs: [lamp, split({ amount: 1500, excluded: true })] });
    expect(refundRoom(purchase)).toBe(6000);
    expect(refundRoom(purchase, lamp.id)).toBe(2500);
    expect(refundRoom(purchase, "gone")).toBe(0);
  });

  it("prefills the refund in the purchase's currency through main-currency amounts", () => {
    const purchase = tx({ amount: 2000, currency: "EUR", amountMain: 8600 });
    expect(refundAmountFor(purchase, tx({ type: "income", amount: 430, currency: "PLN", amountMain: 430 }))).toBe(100);
    expect(refundAmountFor(tx(), tx({ type: "income", amount: 1234, amountMain: 1234 }))).toBe(1234);
  });

  it("offers incoming, relevant, unlinked transactions that fit the amount, also dated before the purchase", () => {
    const purchase = tx({ id: "buy", date: "2026-11-10", amount: 5000, amountMain: 5000 });
    const fits = tx({ id: "fits", type: "income", date: "2026-12-02", amount: 2000, amountMain: 2000 });
    const sameDay = tx({ id: "sameDay", type: "income", date: "2026-11-10", amount: 100, amountMain: 100 });
    const candidates = refundCandidates(purchase, undefined, new Set(), [
      purchase,
      fits,
      sameDay,
      tx({ id: "expense", date: "2026-11-12", amount: 100, amountMain: 100 }),
      tx({ id: "excluded", type: "income", excluded: true, amount: 100, amountMain: 100 }),
      tx({ id: "linked", type: "income", amount: 100, amountMain: 100, refundOf: { transactionId: "x", accountId: "main", month: "2026-11", splitOffId: "s" } }),
      tx({ id: "before", type: "income", date: "2026-11-09", amount: 100, amountMain: 100 }),
      // The whole price may be refunded; more may not
      tx({ id: "whole", type: "income", amount: 5000, amountMain: 5000 }),
      tx({ id: "tooBig", type: "income", amount: 5001, amountMain: 5001 }),
    ]);

    expect(candidates.map(({ id }) => id)).toEqual(["fits", "sameDay", "before", "whole"]);
  });

  it("offers a refund of a whole split-off, not more", () => {
    const part = split({ amount: 2400 });
    const purchase = tx({ id: "buy", amount: 4699, amountMain: 4699, splitOffs: [part] });
    const income = (id: string, amount: number) => tx({ id, type: "income", amount, amountMain: amount });

    expect(refundCandidates(purchase, part.id, new Set(), [income("exact", 2400), income("more", 2401)]).map(({ id }) => id)).toEqual([
      "exact",
    ]);
  });

  it("takes an income already split for what is left of it, in any currency", () => {
    const part = split({ amount: 150000 });
    const purchase = tx({ id: "buy", amount: 189998, amountMain: 189998, splitOffs: [part] });
    const halfUsed = tx({ id: "income", type: "income", amount: 650000, amountMain: 650000, splitOffs: [split({ amount: 500000 })] });

    expect(refundAmountFor(purchase, halfUsed)).toBe(150000);
    expect(refundCandidates(purchase, part.id, new Set(), [halfUsed])).toEqual([halfUsed]);
    const euro = tx({ amount: 2000, currency: "EUR", amountMain: 8600 });
    expect(
      refundAmountFor(euro, tx({ type: "income", amount: 1000, amountMain: 1000, splitOffs: [split({ amount: 570 })] })),
    ).toBe(100);
  });

  it("refunds up to the whole room", () => {
    expect(refundFits(5000, 5000)).toBe(true);
    expect(refundFits(5001, 5000)).toBe(false);
    expect(refundFits(0, 5000)).toBe(false);
  });

  it("ranks refund candidates: the exact amount, then the same merchant, then the closest amount", () => {
    const purchase = tx({ id: "buy", payee: "www.store.steampowered.com", amount: 38000, amountMain: 38000 });
    const income = (id: string, payee: string, amount: number, date: string) =>
      tx({ id, type: "income", payee, amount, amountMain: amount, date });
    const ranked = rankRefundCandidates(purchase, 38000, [
      income("salary", "ACME Sp. z o.o.", 800000, "2026-12-01"),
      income("friend", "Jan Kowalski", 38000, "2026-12-02"),
      income("steamPart", "Steam Refund", 10000, "2026-12-09"),
      income("steam", "STEAM PURCHASE REFUND", 38000, "2026-12-10"),
    ]);

    expect(ranked.map(({ id }) => id)).toEqual(["steam", "friend", "steamPart", "salary"]);
  });

  it("recognizes the merchant in the refund's description, and prefers the date nearest to the purchase", () => {
    const purchase = tx({ id: "buy", payee: "Google GOOGLE*ONE 18M Dublin IRL", date: "2026-11-17", amount: 2400, amountMain: 2400 });
    const income = (id: string, description: string, date: string) =>
      tx({ id, type: "income", payee: "Jan Kowalski", description, amount: 2400, amountMain: 2400, date });
    const ranked = rankRefundCandidates(purchase, 2400, [
      income("later", "rent", "2026-12-20"),
      income("near", "rent", "2026-11-15"),
      income("google", "Google", "2026-12-30"),
    ]);

    expect(ranked.map(({ id }) => id)).toEqual(["google", "near", "later"]);
  });

  it("offers refunds of a shared account only within that account", () => {
    const purchase = tx({ id: "buy", accountId: "household", amount: 5000, amountMain: 5000 });
    const refund = (id: string, accountId: string) => tx({ id, accountId, type: "income", amount: 100, amountMain: 100 });
    const all = [refund("sameShared", "household"), refund("private", "main"), refund("otherShared", "flat")];
    const shared = new Set(["household", "flat"]);

    expect(refundCandidates(purchase, undefined, shared, all).map(({ id }) => id)).toEqual(["sameShared"]);
    expect(refundCandidates(tx({ id: "buy", accountId: "cash", amount: 5000 }), undefined, shared, all).map(({ id }) => id)).toEqual([
      "private",
    ]);
  });

  it("tells linked transactions apart", () => {
    const linkRef = { transactionId: "r", accountId: "main", month: "2026-11" };
    expect(isRefundLinked(tx())).toBe(false);
    expect(isRefundLinked(tx({ refundOf: { ...linkRef, splitOffId: "s" } }))).toBe(true);
    expect(isRefundLinked(tx({ splitOffs: [split({ refund: linkRef, excluded: true })] }))).toBe(true);
  });
});

describe("split-offs edited before they are stored (import preview)", () => {
  it("fits while every part is above zero and their sum below the total", () => {
    expect(splitOffsFit(tx({ splitOffs: [split({ amount: 4000 }), split({ amount: 5999 })] }))).toBe(true);
    expect(splitOffsFit(tx({ splitOffs: [split({ amount: 4000 }), split({ amount: 6000 })] }))).toBe(false);
    expect(splitOffsFit(tx({ splitOffs: [split({ amount: 0 })] }))).toBe(false);
    expect(splitOffsFit(tx())).toBe(true);
  });

  it("a part is zero only while a refund has taken all of it", () => {
    const refund = { transactionId: "r1", accountId: "main", month: "2026-11" };
    const empty = split({ id: "part", amount: 0 });
    expect(splitOffsFit(tx({ splitOffs: [empty, split({ amount: 2400, refund, parentSplitOffId: "part" })] }))).toBe(true);
    expect(splitOffsFit(tx({ splitOffs: [empty, split({ amount: 2400, refund })] }))).toBe(false);
  });

  it("a refund part may take the whole rest", () => {
    const refund = { transactionId: "r1", accountId: "main", month: "2026-11" };
    expect(splitOffsFit(tx({ splitOffs: [split({ amount: 10000, refund })] }))).toBe(true);
  });

  it("adds a part with its own id, counted (not excluded)", () => {
    const added = withSplitOff(tx({ splitOffs: [split({ amount: 1000 })] }), { amount: 2500, categoryId: "home", note: "Soap" });
    expect(added?.splitOffs).toHaveLength(2);
    expect(added?.splitOffs?.[1]).toMatchObject({ amount: 2500, categoryId: "home", note: "Soap", excluded: false });
    expect(added?.splitOffs?.[1].id).toEqual(expect.any(String));
    expect(splitRest(added ?? tx())).toBe(6500);
  });

  it("refuses a part that does not fit", () => {
    expect(withSplitOff(tx(), { amount: 10000, categoryId: null, note: "" })).toBeNull();
  });

  it("edits a part, refusing an edit that does not fit", () => {
    const part = split({ amount: 1000 });
    const splitTx = tx({ splitOffs: [part] });
    expect(withSplitOffPatch(splitTx, part.id, { amount: 3000, note: "Lamp" })?.splitOffs).toEqual([
      { ...part, amount: 3000, note: "Lamp" },
    ]);
    expect(withSplitOffPatch(splitTx, part.id, { amount: 10000 })).toBeNull();
  });

  it("removes a part; the last one leaves the transaction unsplit", () => {
    const [a, b] = [split({}), split({})];
    expect(withoutSplitOff(tx({ splitOffs: [a, b] }), a.id).splitOffs).toEqual([b]);
    expect(withoutSplitOff(tx({ splitOffs: [b] }), b.id).splitOffs).toEqual([]);
  });
});
