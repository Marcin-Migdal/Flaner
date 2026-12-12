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
 * Every split-off above zero and their sum below the total, or equal to it once a refund split-off takes the rest
 * (a purchase refunded in full).
 */
export const splitOffsFit = (transaction: Pick<BudgetTransaction, "amount" | "splitOffs">) => {
  const splitOffs = splitOffsOf(transaction);
  const rest = splitRest(transaction);
  return (
    splitOffs.every((splitOff) => splitOff.amount > 0) &&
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

/**
 * The counted parts of a transaction, as rows the ledger groups by category: the transaction with its rest under
 * its own category, then each split-off that is not excluded under its category (id `<transaction>/<split-off>`,
 * its note as the description). The rest takes the rounding, so the parts add up to `amountMain`. Excluded: none.
 */
export const ledgerEntries = (transaction: BudgetTransaction): BudgetTransaction[] => {
  if (transaction.excluded) return [];
  const splitOffs = splitOffsOf(transaction);
  if (splitOffs.length === 0) return [transaction];

  const mains = splitOffs.map((splitOff) => splitOffAmountMain(transaction, splitOff));
  const rest: BudgetTransaction = {
    ...transaction,
    amount: splitRest(transaction),
    amountMain: transaction.amountMain - mains.reduce((sum, main) => sum + main, 0),
  };
  const parts = splitOffs.flatMap((splitOff, index): BudgetTransaction[] =>
    splitOff.excluded
      ? []
      : [
          {
            ...transaction,
            id: `${transaction.id}/${splitOff.id}`,
            amount: splitOff.amount,
            amountMain: mains[index],
            categoryId: splitOff.categoryId,
            description: splitOff.note || transaction.description,
            splitOffs: [],
          },
        ],
  );
  return [rest, ...parts];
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
 * How much a refund can take (transaction currency): up to the purchase's rest (a whole refund zeroes it), or less
 * than the split-off it is carved out of (a split-off stays above zero).
 */
export const refundRoom = (purchase: BudgetTransaction, splitOffId?: string) => {
  if (splitOffId === undefined) return splitRest(purchase);
  return splitOffsOf(purchase).find((splitOff) => splitOff.id === splitOffId)?.amount ?? 0;
};

/** Whether a refund of `amount` fits: the whole purchase's rest may be refunded, a split-off only in part. */
export const refundFits = (amount: number, room: number, splitOffId?: string) =>
  amount > 0 && (splitOffId === undefined ? amount <= room : amount < room);

/** A refund's amount in the purchase's currency: as is in the same currency, else through main-currency amounts. */
export const refundAmountFor = (purchase: BudgetTransaction, refund: BudgetTransaction) =>
  refund.currency === purchase.currency || purchase.amountMain <= 0
    ? refund.amount
    : Math.round((refund.amountMain * purchase.amount) / purchase.amountMain);

/**
 * Refunds a purchase (or its split-off) can be linked to: incoming, not excluded, not linked yet, dated on or after
 * the purchase, and smaller than the room left (`refundRoom`); a shared account's refunds stay within it
 * (`sharedAccountIds`, ADR 0003 §6). In the given order.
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
      candidate.date >= purchase.date &&
      refundFits(refundAmountFor(purchase, candidate), room, splitOffId),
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
 * Refund candidates, likeliest first: from the same merchant, then the amount closest to the room left, then the
 * earliest. A refund rarely comes from someone else, and usually for the whole price.
 */
export const rankRefundCandidates = (purchase: BudgetTransaction, room: number, candidates: BudgetTransaction[]) =>
  [...candidates].sort(
    (a, b) =>
      Number(similarPayees(purchase.payee, b.payee)) - Number(similarPayees(purchase.payee, a.payee)) ||
      Math.abs(room - refundAmountFor(purchase, a)) - Math.abs(room - refundAmountFor(purchase, b)) ||
      a.date.localeCompare(b.date),
  );
