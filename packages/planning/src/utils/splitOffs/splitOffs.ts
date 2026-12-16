import { differenceInCalendarDays } from "date-fns";
import type {
  BudgetLinkRef,
  BudgetSplitOff,
  BudgetSplitOffInput,
  BudgetSplitOffPatch,
  BudgetTransaction,
  BudgetTransactionRef,
} from "../../api/budget";

/**
 * Split-off and refund maths (GLOSSARY → Split-off, Linked refund). Pure: split-off amounts are in the transaction's
 * currency and carved out of it; main-currency amounts follow the transaction's own `amountMain / amount` ratio.
 */

const splitOffsOf = (transaction: Pick<BudgetTransaction, "splitOffs">) => transaction.splitOffs ?? [];

/** What the transaction counts itself: its total minus every split-off (transaction currency). */
export const splitRest = (transaction: Pick<BudgetTransaction, "amount" | "splitOffs">) =>
  transaction.amount - splitOffsOf(transaction).reduce((sum, splitOff) => sum + splitOff.amount, 0);

/**
 * Every split-off above zero (or at zero once a refund has taken all of it) and their sum below the total, or equal to
 * it once a refund split-off takes the rest (a purchase refunded in full).
 */
export const splitOffsFit = (transaction: Pick<BudgetTransaction, "amount" | "splitOffs">) => {
  const splitOffs = splitOffsOf(transaction);
  const rest = splitRest(transaction);
  return (
    splitOffs.every(
      ({ id, amount }) =>
        amount > 0 || (amount === 0 && splitOffs.some((other) => !!other.refund && other.parentSplitOffId === id)),
    ) &&
    (rest > 0 || (rest === 0 && splitOffs.some((splitOff) => !!splitOff.refund)))
  );
};

const fitting = <T extends Pick<BudgetTransaction, "amount" | "splitOffs">>(transaction: T) =>
  splitOffsFit(transaction) ? transaction : null;

/** Adds a split-off (new id, counted) before the transaction is stored; `null` when it does not fit. */
export const withSplitOff = <T extends Pick<BudgetTransaction, "amount" | "splitOffs">>(
  transaction: T,
  input: BudgetSplitOffInput,
): T | null =>
  fitting({
    ...transaction,
    splitOffs: [...splitOffsOf(transaction), { id: crypto.randomUUID(), ...input, excluded: false }],
  });

/** Edits a split-off before the transaction is stored; `null` when it no longer fits. */
export const withSplitOffPatch = <T extends Pick<BudgetTransaction, "amount" | "splitOffs">>(
  transaction: T,
  splitOffId: string,
  patch: BudgetSplitOffPatch,
): T | null =>
  fitting({
    ...transaction,
    splitOffs: splitOffsOf(transaction).map((splitOff) => (splitOff.id === splitOffId ? { ...splitOff, ...patch } : splitOff)),
  });

/** Removes a split-off before the transaction is stored (the last one leaves it unsplit). */
export const withoutSplitOff = <T extends Pick<BudgetTransaction, "splitOffs">>(transaction: T, splitOffId: string): T => ({
  ...transaction,
  splitOffs: splitOffsOf(transaction).filter((splitOff) => splitOff.id !== splitOffId),
});

/** A split-off's amount in the main currency. */
export const splitOffAmountMain = (
  transaction: Pick<BudgetTransaction, "amount" | "amountMain">,
  splitOff: Pick<BudgetSplitOff, "amount">,
) => (transaction.amount > 0 ? Math.round((splitOff.amount * transaction.amountMain) / transaction.amount) : 0);

/** What the transaction counts itself, in both currencies. The rest takes the rounding, so the parts add up. */
const restAmounts = (transaction: Pick<BudgetTransaction, "amount" | "amountMain" | "splitOffs">) => ({
  amount: splitRest(transaction),
  amountMain: splitOffsOf(transaction).reduce(
    (sum, splitOff) => sum - splitOffAmountMain(transaction, splitOff),
    transaction.amountMain,
  ),
});

/** Nothing of it counts. A linked refund excludes only its rest: an income's other parts still count. */
export const isFullyExcluded = (transaction: BudgetTransaction) =>
  transaction.excluded && !(transaction.refundOf && splitOffsOf(transaction).some((splitOff) => !splitOff.excluded));

/**
 * The counted parts of a transaction, as rows the ledger groups by category: the transaction with its rest under
 * its own category, then each split-off that is not excluded under its category (id `<transaction>/<split-off>`,
 * its note as the description). Excluded: none, but a linked refund's other parts.
 */
export const ledgerEntries = (transaction: BudgetTransaction): BudgetTransaction[] => {
  if (isFullyExcluded(transaction)) return [];
  const splitOffs = splitOffsOf(transaction);
  if (splitOffs.length === 0) return [transaction];

  const rest: BudgetTransaction = { ...transaction, ...restAmounts(transaction) };
  const parts = splitOffs.flatMap((splitOff): BudgetTransaction[] =>
    splitOff.excluded
      ? []
      : [
          {
            ...transaction,
            id: `${transaction.id}/${splitOff.id}`,
            amount: splitOff.amount,
            amountMain: splitOffAmountMain(transaction, splitOff),
            categoryId: splitOff.categoryId,
            description: splitOff.note || transaction.description,
            splitOffs: [],
          },
        ],
  );
  return transaction.excluded ? parts : [rest, ...parts];
};

/** The main-currency amount a transaction counts: without excluded split-offs; 0 when it is excluded. */
export const countedAmountMain = (transaction: BudgetTransaction) =>
  ledgerEntries(transaction).reduce((sum, entry) => sum + entry.amountMain, 0);

/** Where a transaction is stored, as a link points at it. */
export const linkRefOf = ({ id, accountId, date }: BudgetTransactionRef): BudgetLinkRef => ({
  transactionId: id,
  accountId,
  month: date.slice(0, 7),
});

/** Part of a link (a linked refund, or a purchase with a refund split-off). */
export const isRefundLinked = (transaction: BudgetTransaction) =>
  !!transaction.refundOf || splitOffsOf(transaction).some((splitOff) => !!splitOff.refund);

/**
 * How much a refund can take (transaction currency): up to the purchase's rest, or the split-off it is carved out of
 * (a whole refund zeroes it).
 */
export const refundRoom = (purchase: BudgetTransaction, splitOffId?: string) => {
  if (splitOffId === undefined) return splitRest(purchase);
  return splitOffsOf(purchase).find((splitOff) => splitOff.id === splitOffId)?.amount ?? 0;
};

/** Whether a refund of `amount` fits: up to the whole room (`refundRoom`). */
export const refundFits = (amount: number, room: number) => amount > 0 && amount <= room;

/**
 * A refund's amount in the purchase's currency: as is in the same currency, else through main-currency amounts. Of an
 * income already split, only what is left of it.
 */
export const refundAmountFor = (purchase: BudgetTransaction, refund: BudgetTransaction) => {
  const rest = restAmounts(refund);
  return refund.currency === purchase.currency || purchase.amountMain <= 0
    ? rest.amount
    : Math.round((rest.amountMain * purchase.amount) / purchase.amountMain);
};

/**
 * Refunds a purchase (or its split-off) can be linked to: incoming, not excluded, not linked yet, and no more than the
 * room left (`refundRoom`); a shared account's refunds stay within it (`sharedAccountIds`, ADR 0003 §6). The date does
 * not matter: someone may pay their share before the purchase. In the given order.
 */
export const refundCandidates = (
  purchase: BudgetTransaction,
  splitOffId: string | undefined,
  sharedAccountIds: ReadonlySet<string>,
  transactions: BudgetTransaction[],
): BudgetTransaction[] => {
  const room = refundRoom(purchase, splitOffId);
  const reachable = (accountId: string) =>
    accountId === purchase.accountId || !(sharedAccountIds.has(accountId) || sharedAccountIds.has(purchase.accountId));
  return transactions.filter(
    (candidate) =>
      reachable(candidate.accountId) &&
      candidate.type === "income" &&
      !candidate.excluded &&
      !candidate.refundOf &&
      refundFits(refundAmountFor(purchase, candidate), room),
  );
};

// Words of a payee long enough to tell it apart ("steam", "allegro"), lowercased
const payeeWords = (payee: string) => payee.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 4);

/** Whether two payees name the same merchant: a word of one contains a word of the other ("steampowered" / "steam"). */
const similarPayees = (a: string, b: string) => {
  const wordsOfB = payeeWords(b);
  return payeeWords(a).some((word) => wordsOfB.some((other) => word.includes(other) || other.includes(word)));
};

/**
 * Refund candidates, likeliest first: exactly the room left, then the same merchant (in the payee or the description,
 * as when a friend pays a share back), then the closest amount, then the date nearest to the purchase.
 */
export const rankRefundCandidates = (purchase: BudgetTransaction, room: number, candidates: BudgetTransaction[]) => {
  const ranks = new Map(
    candidates.map((candidate) => {
      const missing = Math.abs(room - refundAmountFor(purchase, candidate));
      const sameMerchant = similarPayees(purchase.payee, `${candidate.payee} ${candidate.description}`);
      const days = Math.abs(differenceInCalendarDays(candidate.date, purchase.date));
      return [candidate, [missing === 0 ? 0 : 1, sameMerchant ? 0 : 1, missing, days]];
    }),
  );
  const rankOf = (candidate: BudgetTransaction) => ranks.get(candidate) ?? [];
  return [...candidates].sort((a, b) => {
    const other = rankOf(b);
    return rankOf(a).reduce((order, rank, index) => order || rank - other[index], 0);
  });
};
