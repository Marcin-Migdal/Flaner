import type { QueryKey } from "@tanstack/react-query";
import type { UserType } from "@flaner/shared/types";
import type { BudgetMonth } from "../../../api/budget";
import { monthOfDate } from "../../../utils/monthLedger";

// Budget query keys — the only place that builds them. All fetched (no listeners).
// - `all`: prefix of every budget key (Reset budget drops them).
// - `locked`: the user's stored keys (`budget_keys/{uid}`), read by the Budget gate to pick onboarding or unlock.
//   Onboarding and Reset budget write it with `setQueryData` instead of invalidating it, so a cached `null` always
//   means "no stored keys" (never the stale read from before onboarding).
// - `profile` / `categories` / `accounts`: decrypted per-user documents, read behind the gate.
// - `sharedAccountCount`: how many shared accounts a reset would leave, read while locked (Reset budget at unlock).
// - `transactions`: the decrypted transactions of all the user's accounts in one month (one month-range query).
// - `rules`: the decrypted categorization rules (`budget_rules/{uid}`); every write that sets a category can teach one.
// - `plan`: the decrypted plan of one month (`budget_plans/{uid}_{month}`), `null` while the month has none.
// - `lastPlanBefore`: the latest plan before a month (Copy from <last planned month>); every plan write makes it stale.
// - `recurring`: every recurring transaction of the user's accounts with its matches (`budget_recurring`).
// - `recurringSync`: the shared-account recurring sync (#326), run once per page load; never invalidated.
// - `accountMembers` / `inviteCandidates`: one account's members and pending invitations (Members panel) and the
//   friends offered by the invite dialog (`budget_invitations`, profiles, public keys).
// - `invitations`: the invitations the user received, opened with their private key (Budget banner).
// - `safetyCode`: the user's Safety code with another member or friend, from both published public keys. Nothing here
//   writes a key, so it is never invalidated; the query keeps no cache (a friend's reset changes it).
// - `receivedInvitations`: the same invitations without what is encrypted ("Waiting for you" on Start). The only
//   listener-backed key: outside `all`, because a listener does not fill the cache again after a lock or a reset.
export const budgetKeys = {
  all: ["budget"],
  locked: (uid: string) => ["budget", "locked", uid],
  profile: (uid: string) => ["budget", "profile", uid],
  categories: (uid: string) => ["budget", "categories", uid],
  rules: (uid: string) => ["budget", "rules", uid],
  accounts: (uid: string) => ["budget", "accounts", uid],
  sharedAccountCount: (uid: string) => ["budget", "sharedAccountCount", uid],
  /** Prefix of every month's transactions. */
  allTransactions: (uid: string) => ["budget", "transactions", uid],
  transactions: (uid: string, month: BudgetMonth) => [...budgetKeys.allTransactions(uid), month],
  /** Transactions of the months `from`..`to` (refund candidates); under `allTransactions`, so writes reach it. */
  transactionsRange: (uid: string, from: BudgetMonth, to: BudgetMonth) => [
    ...budgetKeys.allTransactions(uid),
    "range",
    from,
    to,
  ],
  /** Ids of the accounts holding at least one transaction (currency locks); stale with the accounts. */
  accountsWithTransactions: (uid: string) => [...budgetKeys.accounts(uid), "withTransactions"],
  /** One account's transaction count (delete confirmation). */
  accountTransactionCount: (uid: string, accountId: string) => ["budget", "accountTransactionCount", uid, accountId],
  plan: (uid: string, month: BudgetMonth) => ["budget", "plan", uid, month],
  /** Prefix of every `lastPlanBefore`. */
  lastPlans: (uid: string) => ["budget", "lastPlan", uid],
  lastPlanBefore: (uid: string, month: BudgetMonth) => [...budgetKeys.lastPlans(uid), month],
  /** How many transactions use the categories (delete confirmation). */
  categoryTransactionCount: (uid: string, categoryIds: string[]) => [
    "budget",
    "categoryTransactionCount",
    uid,
    categoryIds.join(","),
  ],
  recurring: (uid: string) => ["budget", "recurring", uid],
  recurringSync: (uid: string) => ["budget", "recurringSync", uid],
  accountMembers: (uid: string, accountId: string) => ["budget", "accountMembers", uid, accountId],
  inviteCandidates: (uid: string, accountId: string) => ["budget", "inviteCandidates", uid, accountId],
  safetyCode: (uid: string, otherId: string) => ["budget", "safetyCode", uid, otherId],
  /** The user's received invitations (Budget banner). */
  invitations: (uid: string) => ["budget", "invitations", uid],
  receivedInvitations: (uid: string) => ["budgetInvitations", "received", uid],
  /** A published rate (`getExchangeRate`); never changes, so it is never invalidated. */
  exchangeRate: (from: string, to: string, date: string) => ["budget", "exchangeRate", from, to, date],
};

/**
 * A key whose data is decrypted, so Lock budget drops it: every budget key but the two read while locked, the stored
 * keys and the shared account count (Reset budget).
 */
export const isDecryptedBudgetKey = ([scope, name]: QueryKey) =>
  scope === "budget" && name !== "locked" && name !== "sharedAccountCount";

/** Which keys each budget write makes stale. */
export const budgetInvalidation = {
  // Every transaction write below also re-matches the recurring transactions
  /** Adding or deleting a transaction changes its month only (and which accounts hold transactions). */
  transactionsChanged: ({ uid }: UserType, { date }: { date: string }) => [
    budgetKeys.transactions(uid, monthOfDate(date)),
    budgetKeys.accountsWithTransactions(uid),
    budgetKeys.recurring(uid),
  ],
  /** A manual entry with a category also teaches a rule. */
  transactionAdded: (user: UserType, input: { date: string }) => [
    ...budgetInvalidation.transactionsChanged(user, input),
    budgetKeys.rules(user.uid),
  ],
  /** Edits and bulk deletes change every month a transaction left or moved to. */
  transactionsInMonths: ({ uid }: UserType, dates: string[]) => [
    ...[...new Set(dates.map(monthOfDate))].map((month) => budgetKeys.transactions(uid, month)),
    budgetKeys.accountsWithTransactions(uid),
    budgetKeys.recurring(uid),
  ],
  /**
   * Deletes, split-offs and refund links: a linked refund on the other side may sit in any month and account, so
   * every loaded month is refetched.
   */
  linkedTransactionsChanged: ({ uid }: UserType) => [
    budgetKeys.allTransactions(uid),
    budgetKeys.accountsWithTransactions(uid),
    budgetKeys.recurring(uid),
  ],
  /** Edits also teach a rule when they set or change a category. */
  transactionsEdited: (user: UserType, dates: string[]) => [
    ...budgetInvalidation.transactionsInMonths(user, dates),
    budgetKeys.rules(user.uid),
  ],
  /** An import changes every month it adds to, and teaches from the rows changed in the preview. */
  transactionsImported: ({ uid }: UserType, { inputs }: { inputs: { date: string }[] }) => [
    ...[...new Set(inputs.map(({ date }) => monthOfDate(date)))].map((month) => budgetKeys.transactions(uid, month)),
    budgetKeys.accountsWithTransactions(uid),
    budgetKeys.rules(uid),
    budgetKeys.recurring(uid),
  ],
  /** Settings → Rules: edit or delete a rule. */
  rulesChanged: ({ uid }: UserType) => [budgetKeys.rules(uid)],
  /** Add, rename, re-currency, hide / show. Hiding is applied by the month ledger from the accounts list. */
  accountsChanged: ({ uid }: UserType) => [budgetKeys.accounts(uid)],
  /** Invite (pins the friend's key in the profile) or cancel: the account's member list and invite dialog. */
  invitationsChanged: ({ uid }: UserType, { accountId }: { accountId: string }) => [
    budgetKeys.accountMembers(uid, accountId),
    budgetKeys.inviteCandidates(uid, accountId),
    budgetKeys.profile(uid),
  ],
  /** Rejecting removes the invitation only. */
  invitationRejected: ({ uid }: UserType) => [budgetKeys.invitations(uid)],
  /** Accepting adds the account with its whole history and recurring transactions. */
  invitationAccepted: ({ uid }: UserType) => [
    budgetKeys.invitations(uid),
    budgetKeys.accounts(uid),
    budgetKeys.allTransactions(uid),
    budgetKeys.recurring(uid),
  ],
  /** Leaving takes the account with its transactions and recurring transactions out of the Budget. */
  accountLeft: ({ uid }: UserType) => [
    budgetKeys.accounts(uid),
    budgetKeys.profile(uid),
    budgetKeys.allTransactions(uid),
    budgetKeys.recurring(uid),
  ],
  /** A removed member leaves the account's member list (and the members shown on the account). */
  memberRemoved: ({ uid }: UserType, { accountId }: { accountId: string }) => [
    budgetKeys.accountMembers(uid, accountId),
    budgetKeys.inviteCandidates(uid, accountId),
    budgetKeys.accounts(uid),
  ],
  /** Roles swap: the member list and the owner-only actions on the account. */
  ownershipTransferred: ({ uid }: UserType, { accountId }: { accountId: string }) => [
    budgetKeys.accountMembers(uid, accountId),
    budgetKeys.accounts(uid),
  ],
  /** Main account or main currency. */
  profileChanged: ({ uid }: UserType) => [budgetKeys.profile(uid)],
  /** The account's transactions go with it. */
  accountDeleted: ({ uid }: UserType) => [
    budgetKeys.accounts(uid),
    budgetKeys.profile(uid),
    budgetKeys.allTransactions(uid),
    budgetKeys.recurring(uid),
  ],
  /**
   * A deleted category moves (or uncategorizes) transactions in any month and account, recurring transactions and
   * rules. Tree edits need nothing: the mutation stores the saved tree in the cache.
   */
  categoryDeleted: ({ uid }: UserType) => [
    budgetKeys.categories(uid),
    budgetKeys.rules(uid),
    budgetKeys.allTransactions(uid),
    budgetKeys.recurring(uid),
  ],
  /** Make recurring, add from / dismiss a suggestion, stop, delete: only the recurring data changes. */
  recurringChanged: ({ uid }: UserType) => [budgetKeys.recurring(uid)],
  /** The shared-account sync (#326) wrote the viewer's matches and excluded new matches in `months`. */
  recurringSynced: ({ uid }: Pick<UserType, "uid">, months: BudgetMonth[]) => [
    budgetKeys.recurring(uid),
    ...months.map((month) => budgetKeys.transactions(uid, month)),
  ],
  /**
   * Exclude / include a recurring transaction, edit its rule or link an occurrence by hand: a new match of an excluded
   * recurring transaction excludes its transaction, which may sit in any month (#264).
   */
  recurringMatchesChanged: ({ uid }: UserType) => [budgetKeys.recurring(uid), budgetKeys.allTransactions(uid)],
  /** A limit or planned income changes its month's plan only. */
  planChanged: ({ uid }: UserType, { month }: { month: BudgetMonth }) => [
    budgetKeys.plan(uid, month),
    budgetKeys.lastPlans(uid),
  ],
  // New salt / wrapped keys: a cached copy would no longer unlock
  rewrapKeys: ({ uid }: UserType) => [budgetKeys.locked(uid)],
};
