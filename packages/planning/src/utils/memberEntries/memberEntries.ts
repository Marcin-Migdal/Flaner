import type {
  BudgetMemberEntries,
  BudgetMonthPayload,
  BudgetRecurringPayload,
  BudgetRecurring,
  BudgetRecurringMemberEntry,
  BudgetSplitOff,
  BudgetSplitOffMemberEntry,
  BudgetTransaction,
  BudgetTransactionMemberEntry,
  StoredBudgetRecurring,
  StoredBudgetSplitOff,
  StoredBudgetTransaction,
} from "../../api/budget";
import type { RuleSubject } from "../categorizationRules";

/**
 * Per-member categories, confirmations and exclusions on shared accounts (ADR 0003 §6). Pure: the budget API resolves
 * every stored item for the viewer on read (so the rest of the app sees one `categoryId / confirmed / excluded`) and
 * stores it back on write, touching only the viewer's own entry. An item in today's shape (no `members`) belongs to its
 * `legacyOwner`: the only member of the private account it was written on.
 */

/** Who reads: their uid and their own categorization rules' guess (`guessCategory`) for an item without their entry. */
export type BudgetViewer = { uid: string; guess: (subject: RuleSubject) => string | null };

type ResolvedTransaction = Omit<BudgetTransaction, "accountId">;
type ResolvedRecurring = Omit<BudgetRecurring, "accountId">;

/** An item as it was read: stored, resolved for the viewer, and whose its legacy-shaped fields are. */
export type ReadItem<Stored, Resolved> = { stored: Stored; resolved: Resolved; legacyOwner: string };

const transactionEntries = (
  stored: StoredBudgetTransaction,
  legacyOwner: string,
): BudgetMemberEntries<BudgetTransactionMemberEntry> =>
  "members" in stored
    ? stored.members
    : { [legacyOwner]: { categoryId: stored.categoryId, confirmed: stored.confirmed, excluded: stored.excluded } };

const splitOffEntries = (
  stored: StoredBudgetSplitOff,
  legacyOwner: string,
): BudgetMemberEntries<BudgetSplitOffMemberEntry> =>
  "members" in stored ? stored.members : { [legacyOwner]: { categoryId: stored.categoryId, excluded: stored.excluded } };

/** A recurring transaction's per-member part: the category and the matches made with it (`unlinked` only when set). */
const recurringEntryOf = ({ categoryId, occurrences, unlinked }: BudgetRecurringMemberEntry): BudgetRecurringMemberEntry => ({
  categoryId,
  occurrences,
  ...(unlinked && { unlinked }),
});

const recurringEntries = (
  stored: StoredBudgetRecurring,
  legacyOwner: string,
): BudgetMemberEntries<BudgetRecurringMemberEntry> =>
  "members" in stored ? stored.members : { [legacyOwner]: recurringEntryOf(stored) };

const transactionFields = (stored: StoredBudgetTransaction) => {
  if ("members" in stored) {
    const { members: _members, ...fields } = stored;
    return fields;
  }
  const { categoryId: _categoryId, confirmed: _confirmed, excluded: _excluded, ...fields } = stored;
  return fields;
};

const splitOffFields = (stored: StoredBudgetSplitOff) => {
  if ("members" in stored) {
    const { members: _members, ...fields } = stored;
    return fields;
  }
  const { categoryId: _categoryId, excluded: _excluded, ...fields } = stored;
  return fields;
};

const recurringFields = (stored: StoredBudgetRecurring) => {
  if ("members" in stored) {
    const { members: _members, ...fields } = stored;
    return fields;
  }
  const { categoryId: _categoryId, occurrences: _occurrences, unlinked: _unlinked, ...fields } = stored;
  return fields;
};

/**
 * The entries with the viewer's own one set. A guess the viewer left as it was (no entry before, same values as read)
 * stays in memory only, so a later rule change can still improve it.
 */
const withOwnEntry = <E>(entries: BudgetMemberEntries<E>, uid: string, own: E, readAs: E | undefined) =>
  entries[uid] === undefined && readAs !== undefined && JSON.stringify(own) === JSON.stringify(readAs)
    ? entries
    : { ...entries, [uid]: own };

const resolveSplitOff = (
  stored: StoredBudgetSplitOff,
  viewer: BudgetViewer,
  legacyOwner: string,
  subject: RuleSubject,
): BudgetSplitOff => {
  const fields = splitOffFields(stored);
  const entry = splitOffEntries(stored, legacyOwner)[viewer.uid] ?? { categoryId: viewer.guess(subject), excluded: false };
  // A refund split-off is excluded for every member: the refund's exclusion applies to the whole account
  return { ...fields, categoryId: entry.categoryId, excluded: entry.excluded || !!fields.refund };
};

/** The viewer's transaction: their own entry, or their rules' guess (unconfirmed, counted) when they have none. */
export const resolveTransaction = (
  stored: StoredBudgetTransaction,
  viewer: BudgetViewer,
  legacyOwner: string,
): ResolvedTransaction => {
  const { splitOffs, ...fields } = transactionFields(stored);
  const entry = transactionEntries(stored, legacyOwner)[viewer.uid] ?? {
    categoryId: viewer.guess(fields),
    confirmed: false,
    excluded: false,
  };
  return {
    ...fields,
    categoryId: entry.categoryId,
    confirmed: entry.confirmed,
    // A linked refund is excluded for every member
    excluded: entry.excluded || !!fields.refundOf,
    ...(splitOffs && { splitOffs: splitOffs.map((splitOff) => resolveSplitOff(splitOff, viewer, legacyOwner, fields)) }),
  };
};

/**
 * The viewer's own `excluded` to store: a link's exclusion is derived on read for every member, so while linked the
 * entry keeps what it held before (an unlink then counts the item again for every member).
 */
const ownExclusion = (excluded: boolean, linked: boolean, before: { excluded: boolean } | undefined) =>
  linked ? (before?.excluded ?? false) : excluded;

const storeSplitOff = (
  { categoryId, excluded, ...fields }: BudgetSplitOff,
  read: ReadItem<StoredBudgetTransaction, ResolvedTransaction> | undefined,
  uid: string,
): StoredBudgetSplitOff => {
  const stored = read?.stored.splitOffs?.find((splitOff) => splitOff.id === fields.id);
  const readAs = read?.resolved.splitOffs?.find((splitOff) => splitOff.id === fields.id);
  const entries = stored && read ? splitOffEntries(stored, read.legacyOwner) : {};
  const linked = !!fields.refund;
  const before = entries[uid];
  return {
    ...fields,
    members: withOwnEntry(
      entries,
      uid,
      { categoryId, excluded: ownExclusion(excluded, linked, before) },
      readAs && { categoryId: readAs.categoryId, excluded: ownExclusion(readAs.excluded, linked, before) },
    ),
  };
};

/**
 * The transaction to store after the viewer's write. Private account (`shared` false): today's shape. Shared: the
 * viewer's values go to their own entry only; the other members' entries stay as `read` (absent for a new one) had them.
 */
export const storeTransaction = (
  next: ResolvedTransaction,
  read: ReadItem<StoredBudgetTransaction, ResolvedTransaction> | undefined,
  uid: string,
  shared: boolean,
): StoredBudgetTransaction => {
  if (!shared) return next;
  const { categoryId, confirmed, excluded, splitOffs, ...fields } = next;
  const entries = read ? transactionEntries(read.stored, read.legacyOwner) : {};
  const linked = !!fields.refundOf;
  const before = entries[uid];
  const readAs = read && {
    categoryId: read.resolved.categoryId,
    confirmed: read.resolved.confirmed,
    excluded: ownExclusion(read.resolved.excluded, linked, before),
  };
  return {
    ...fields,
    members: withOwnEntry(entries, uid, { categoryId, confirmed, excluded: ownExclusion(excluded, linked, before) }, readAs),
    ...(splitOffs && { splitOffs: splitOffs.map((splitOff) => storeSplitOff(splitOff, read, uid)) }),
  };
};

/**
 * The viewer's recurring transaction: their own category and matches (each member matches with their own categories),
 * or their rules' guess for its payee and no matches yet.
 */
export const resolveRecurring = (
  stored: StoredBudgetRecurring,
  viewer: BudgetViewer,
  legacyOwner: string,
): ResolvedRecurring => {
  const fields = recurringFields(stored);
  const entry = recurringEntries(stored, legacyOwner)[viewer.uid] ?? {
    categoryId: viewer.guess({ type: fields.type, payee: fields.payee, description: "" }),
    occurrences: {},
  };
  return { ...fields, ...recurringEntryOf(entry) };
};

/** As `storeTransaction`, for a recurring transaction. */
export const storeRecurring = (
  next: ResolvedRecurring,
  read: ReadItem<StoredBudgetRecurring, ResolvedRecurring> | undefined,
  uid: string,
  shared: boolean,
): StoredBudgetRecurring => {
  if (!shared) return next;
  const { categoryId: _categoryId, occurrences: _occurrences, unlinked: _unlinked, ...fields } = next;
  return {
    ...fields,
    members: withOwnEntry(
      read ? recurringEntries(read.stored, read.legacyOwner) : {},
      uid,
      recurringEntryOf(next),
      read && recurringEntryOf(read.resolved),
    ),
  };
};

/** Whether resolving these transactions for `uid` needs a guess (so the caller loads the viewer's rules only then). */
export const needsGuess = (transactions: StoredBudgetTransaction[], uid: string, legacyOwner: string) =>
  transactions.some(
    (stored) =>
      transactionEntries(stored, legacyOwner)[uid] === undefined ||
      stored.splitOffs?.some((splitOff) => splitOffEntries(splitOff, legacyOwner)[uid] === undefined),
  );

export const recurringNeedsGuess = (list: StoredBudgetRecurring[], uid: string, legacyOwner: string) =>
  list.some((stored) => recurringEntries(stored, legacyOwner)[uid] === undefined);

const without = <E>(entries: BudgetMemberEntries<E>, uid: string): BudgetMemberEntries<E> => {
  const { [uid]: _gone, ...rest } = entries;
  return rest;
};

const transactionWithoutMember = (stored: StoredBudgetTransaction, uid: string, legacyOwner: string): StoredBudgetTransaction => {
  const { splitOffs, ...fields } = transactionFields(stored);
  return {
    ...fields,
    members: without(transactionEntries(stored, legacyOwner), uid),
    ...(splitOffs && {
      splitOffs: splitOffs.map((splitOff) => ({
        ...splitOffFields(splitOff),
        members: without(splitOffEntries(splitOff, legacyOwner), uid),
      })),
    }),
  };
};

/**
 * A month payload without `uid`'s per-member entries (leaving or removal, ADR 0003 §7). Every item is stored in the
 * per-member shape, so a legacy-shaped one stays with its `legacyOwner` whoever is the account's first member next.
 */
export const withoutMemberMonth = (
  { transactions }: BudgetMonthPayload,
  uid: string,
  legacyOwner: string,
): BudgetMonthPayload => ({
  transactions: transactions.map((stored) => transactionWithoutMember(stored, uid, legacyOwner)),
});

/** As `withoutMemberMonth`, for a recurring payload: also drops `uid`'s dismissed suggestion keys. */
export const withoutMemberRecurring = (
  { recurring, dismissedKeys = [], memberDismissedKeys = {} }: BudgetRecurringPayload,
  uid: string,
  legacyOwner: string,
): BudgetRecurringPayload => {
  const { [uid]: _gone, ...keys }: Record<string, string[]> = {
    ...(dismissedKeys.length > 0 && { [legacyOwner]: dismissedKeys }),
    ...memberDismissedKeys,
  };
  return {
    recurring: recurring.map((stored) => ({
      ...recurringFields(stored),
      members: without(recurringEntries(stored, legacyOwner), uid),
    })),
    ...(Object.keys(keys).length > 0 && { memberDismissedKeys: keys }),
  };
};
