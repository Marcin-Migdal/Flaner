// Splits query keys — the only place that builds them.
// - `userGroups` is listener-backed: the group documents (balances, counters, `updatedAt`) arrive by themselves.
// - `expenses` / `settlements` (the group feed) are fetched. Every split write — expense, settlement, currency
//   conversion, participants, settings — goes through a transaction that bumps the group's `updatedAt`,
//   so `useSyncSplitGroupFeed` refetches the feed once when the listener delivers it.
// - `pendingByPayer` (the user's own settlements waiting for a confirmation, from all groups) is listener-backed too.
// - `pendingByReceiver` (the settlements the user has to confirm, from all groups): the same.
// - `hasGroup` (whether there is any split group, for the greyed out quick actions on Start) is listener-backed too.
// Therefore no split mutation invalidates anything (a mutation-side invalidation would fetch the feed twice).
export const splitKeys = {
  userGroups: (uid: string) => ["splits", "userGroups", uid],
  hasGroup: (uid: string) => ["splits", "hasGroup", uid],
  pendingByPayer: (uid: string) => ["splits", "pendingByPayer", uid],
  pendingByReceiver: (uid: string) => ["splits", "pendingByReceiver", uid],
  expenses: (groupId: string) => ["splits", "group", groupId, "expenses"],
  settlements: (groupId: string) => ["splits", "group", groupId, "settlements"],
};

/** Keys made stale by a change of the (listener-backed) group document, see `useSyncSplitGroupFeed`. */
export const splitInvalidation = {
  groupUpdated: (groupId: string) => [splitKeys.expenses(groupId), splitKeys.settlements(groupId)],
  expensesCountChanged: (groupId: string) => [splitKeys.expenses(groupId)],
  settlementsCountChanged: (groupId: string) => [splitKeys.settlements(groupId)],
};
