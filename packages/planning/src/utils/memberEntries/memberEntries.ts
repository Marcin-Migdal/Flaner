import type {
  BudgetMemberEntries,
  BudgetMonthPayload,
  BudgetRecurringPayload,
  BudgetRecurring,
  BudgetRecurringMatch,
  BudgetRecurringMemberEntry,
  BudgetSplitOff,
  BudgetTransaction,
  StoredBudgetRecurring,
  StoredBudgetSplitOff,
  StoredBudgetTransaction,
} from "../../api/budget";
import type { RuleSubject } from "../categorizationRules";
import { nextOccurrence } from "../repeatRules";

/**
 * Per-member categories, confirmations and exclusions (ADR 0003 §6). Pure: the budget API resolves every stored item
 * for the viewer on read (so the rest of the app sees one `categoryId / confirmed / excluded`) and stores it back on
 * write, touching only the viewer's own entry. Every account stores its items this way; a private one holds only its
 * member's entries, so sharing or leaving an account never changes the shape.
 */

/** Who reads: their uid and their own categorization rules' guess (`guessCategory`) for an item without their entry. */
export type BudgetViewer = { uid: string; guess: (subject: RuleSubject) => string | null };

type ResolvedTransaction = Omit<BudgetTransaction, "accountId">;
type ResolvedRecurring = Omit<BudgetRecurring, "accountId">;

/** An item as it was read: stored, and resolved for the viewer. */
export type ReadItem<Stored, Resolved> = { stored: Stored; resolved: Resolved };

/**
 * A recurring transaction's per-member part: the category, the matches made with it and its exclusion (`unlinked` and
 * `excluded` only when set).
 */
const recurringEntryOf = ({
  categoryId,
  occurrences,
  unlinked,
  excluded,
}: BudgetRecurringMemberEntry): BudgetRecurringMemberEntry => ({
  categoryId,
  occurrences,
  ...(unlinked && { unlinked }),
  ...(excluded && { excluded }),
});

/**
 * The entries with the viewer's own one set. A guess the viewer left as it was (no entry before, same values as read)
 * stays in memory only, so a later rule change can still improve it.
 */
const withOwnEntry = <E>(entries: BudgetMemberEntries<E>, uid: string, own: E, readAs: E | undefined) =>
  entries[uid] === undefined && readAs !== undefined && JSON.stringify(own) === JSON.stringify(readAs)
    ? entries
    : { ...entries, [uid]: own };

const resolveSplitOff = (
  { members, ...fields }: StoredBudgetSplitOff,
  viewer: BudgetViewer,
  subject: RuleSubject,
): BudgetSplitOff => {
  const entry = members[viewer.uid] ?? { categoryId: viewer.guess(subject), excluded: false };
  // A refund split-off is excluded for every member: the refund's exclusion applies to the whole account
  return { ...fields, categoryId: entry.categoryId, excluded: entry.excluded || !!fields.refund };
};

/** The viewer's transaction: their own entry, or their rules' guess (unconfirmed, counted) when they have none. */
export const resolveTransaction = (
  { members, splitOffs, ...fields }: StoredBudgetTransaction,
  viewer: BudgetViewer,
): ResolvedTransaction => {
  const entry = members[viewer.uid] ?? { categoryId: viewer.guess(fields), confirmed: false, excluded: false };
  return {
    ...fields,
    categoryId: entry.categoryId,
    confirmed: entry.confirmed,
    // A linked refund is excluded for every member
    excluded: entry.excluded || !!fields.refundOf,
    ...(splitOffs && { splitOffs: splitOffs.map((splitOff) => resolveSplitOff(splitOff, viewer, fields)) }),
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
  const entries = read?.stored.splitOffs?.find((splitOff) => splitOff.id === fields.id)?.members ?? {};
  const readAs = read?.resolved.splitOffs?.find((splitOff) => splitOff.id === fields.id);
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
 * The transaction to store after the viewer's write: the viewer's values go to their own entry only; the other members'
 * entries stay as `read` (absent for a new one) had them.
 */
export const storeTransaction = (
  next: ResolvedTransaction,
  read: ReadItem<StoredBudgetTransaction, ResolvedTransaction> | undefined,
  uid: string,
): StoredBudgetTransaction => {
  const { categoryId, confirmed, excluded, splitOffs, ...fields } = next;
  const entries = read?.stored.members ?? {};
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
export const resolveRecurring = ({ members, ...fields }: StoredBudgetRecurring, viewer: BudgetViewer): ResolvedRecurring => {
  const entry = members[viewer.uid] ?? {
    categoryId: viewer.guess({ type: fields.type, payee: fields.payee, description: "" }),
    occurrences: {},
  };
  return { ...fields, ...recurringEntryOf(entry) };
};

/**
 * For a viewer without an entry: the match another member's entry holds for the rule's first occurrence (its source
 * transaction), whose category for the viewer becomes theirs at their first sync (#326); `undefined` otherwise.
 */
export const recurringSource = ({ members, rule }: StoredBudgetRecurring, uid: string): BudgetRecurringMatch | undefined => {
  const first = nextOccurrence(rule, rule.start);
  if (members[uid] || !first) return undefined;
  return Object.values(members).find((entry) => entry?.occurrences[first])?.occurrences[first];
};

/** As `storeTransaction`, for a recurring transaction. */
export const storeRecurring = (
  next: ResolvedRecurring,
  read: ReadItem<StoredBudgetRecurring, ResolvedRecurring> | undefined,
  uid: string,
): StoredBudgetRecurring => {
  const { categoryId: _categoryId, occurrences: _occurrences, unlinked: _unlinked, excluded: _excluded, ...fields } = next;
  return {
    ...fields,
    members: withOwnEntry(read?.stored.members ?? {}, uid, recurringEntryOf(next), read && recurringEntryOf(read.resolved)),
  };
};

/** Whether resolving these transactions for `uid` needs a guess (so the caller loads the viewer's rules only then). */
export const needsGuess = (transactions: StoredBudgetTransaction[], uid: string) =>
  transactions.some(
    ({ members, splitOffs }) =>
      members[uid] === undefined || splitOffs?.some((splitOff) => splitOff.members[uid] === undefined),
  );

export const recurringNeedsGuess = (list: StoredBudgetRecurring[], uid: string) =>
  list.some(({ members }) => members[uid] === undefined);

const without = <E>(entries: BudgetMemberEntries<E>, uid: string): BudgetMemberEntries<E> => {
  const { [uid]: _gone, ...rest } = entries;
  return rest;
};

/** A month payload without `uid`'s per-member entries (leaving, removal or a departed member, ADR 0003 §7). */
export const withoutMemberMonth = ({ transactions }: BudgetMonthPayload, uid: string): BudgetMonthPayload => ({
  transactions: transactions.map(({ members, splitOffs, ...fields }) => ({
    ...fields,
    members: without(members, uid),
    ...(splitOffs && {
      splitOffs: splitOffs.map((splitOff) => ({ ...splitOff, members: without(splitOff.members, uid) })),
    }),
  })),
});

/** As `withoutMemberMonth`, for a recurring payload: also drops `uid`'s dismissed suggestion keys. */
export const withoutMemberRecurring = (
  { recurring, memberDismissedKeys = {} }: BudgetRecurringPayload,
  uid: string,
): BudgetRecurringPayload => {
  const { [uid]: _gone, ...keys } = memberDismissedKeys;
  return {
    recurring: recurring.map(({ members, ...fields }) => ({ ...fields, members: without(members, uid) })),
    ...(Object.keys(keys).length > 0 && { memberDismissedKeys: keys }),
  };
};
