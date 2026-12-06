# #274 — Can a rule let account members list an account's months through `get()` on the query's `accountId`?

Research ticket for map #149 (shared accounts), blocking #253. Date: 2026-12-06.

## Short answer

1. **Yes.** A list query `where('accountId', '==', X)` on `budget_months` / `budget_recurring` is allowed by
   `request.auth.uid in get(/databases/$(database)/documents/budget_accounts/$(resource.data.accountId)).data.memberIds`.
   The equality filter fixes `resource.data.accountId` for every possible result, so the rules engine can resolve the
   `get()` path once and prove the query. It also works combined with `||` and
   `request.auth.uid in resource.data.memberIds`, in either order, so the existing `memberIds array-contains me`
   queries keep working. Verified on the Firestore emulator (probe below); the Firebase docs do not cover `get()`
   with a query-derived path explicitly.
2. **The limit is 20 document access calls per batched write / transaction (and 10 per single operation in it), but
   repeated reads of the same document are not counted again.** On the emulator, a batch of one account update plus
   499 month writes, each rule calling `getAfter()` on the same account doc twice, succeeds; a control batch of 21
   writes reading 21 different docs fails. The docs only say "some document access calls may be cached, and cached
   calls do not count towards the limits", without promising which ones.

## Sources

- [Securely query data](https://firebase.google.com/docs/firestore/security/rules-query): "security rules are not
  filters — queries are all or nothing"; rules evaluate "a query against its potential result set instead of the
  actual field values"; an equality constraint such as `.where("published", "==", true)` "guarantees that
  `resource.data.published` is `true` for any result". The page's `||` example
  (`resource.data.published == true || request.auth.uid == resource.data.author`) shows a disjunction over
  query-constrained fields. For `in` / `OR` queries "each comparison value must meet the security rule constraints".
  The page says nothing about `get()` / `exists()` inside list rules or about `resource.data` in a document path.
- [Writing conditions for security rules — Access other documents](https://firebase.google.com/docs/firestore/security/rules-conditions):
  `get()` / `exists()` need a fully specified path with `$(variable)` escaping; `getAfter()` reads the state after the
  batch / transaction; access-call limit 10 for single-document requests and queries, 20 for multi-document reads,
  transactions and batched writes, "the previous limit of 10 also applies to each operation"; "exceeding either limit
  results in a permission denied error"; "some document access calls may be cached, and cached calls do not count
  towards the limits"; every access call is billed as a read, even when the request is denied.
- [Quotas and limits — Security rules](https://firebase.google.com/docs/firestore/quotas): same 10 / 20 limits and the
  same caching sentence. No per-batch write count is listed today (only the 10 MiB request size and transaction time
  limits); the app's own batches stay at 500 writes.
- [Transactions and batched writes](https://firebase.google.com/docs/firestore/manage-data/transactions): "20 document
  access calls for the entire atomic operation … in addition to the normal 10 call limit for each single document
  operation in the batch", with a worked example that sums calls per write.

## Empirical check (Firestore emulator)

Probe: [`274-probe.spec.ts`](./274-probe.spec.ts) (inline ruleset, never the real `firestore.rules`).
firebase-tools 15.34.1, `@firebase/rules-unit-testing` 5.0.2, JDK 21. **19 / 19 passed.**

Setup for Q1: `budget_accounts/accA.memberIds = [owner, friend]`, `accB.memberIds = [owner]`; months of both accounts
have `memberIds = [owner]` only (the friend's state right after accepting, before the months are rewritten).

| Rule variant | friend: `accountId == accA` | stranger / friend on `accB` | no `accountId` filter | `accountId in [accA, accB]` | owner: `memberIds array-contains owner` |
| --- | --- | --- | --- | --- | --- |
| `get(account(resource.data.accountId))` only | ✅ both months | ❌ | ❌ | ❌ | ❌ (no account to `get()`) |
| `uid in resource.data.memberIds \|\| uid in get(…)` | ✅ | ❌ | ❌ | ❌ | ✅ |
| `uid in get(…) \|\| uid in resource.data.memberIds` | ✅ | ❌ | ❌ | ❌ | ✅ |

The third row shows an unresolvable `get()` (path unknown for an `array-contains` query) does not poison the `||`:
the other branch still proves the query, so the order of the branches does not matter.

Q2 (batched writes, `writeBatch`):

| Batch | Result |
| --- | --- |
| 20 writes, each rule `exists()` on a different doc | ✅ |
| 21 writes, each rule `exists()` on a different doc (control) | ❌ limit enforced |
| account `memberIds` update + 499 month `set`s, each rule calling `getAfter()` on the same account doc twice | ✅ |
| 500 month `set`s, each rule `get()` on the same account doc | ✅ |
| 30 month `set`s by a non-member, same rule | ❌ |

So repeated reads of one document within a request are counted once (emulator). Production uses the same caching
statement in the docs but does not guarantee it; confirm the accept / leave / remove batch on DEV (Deploy Firestore on
the feature branch) before merging #253, with the largest realistic month count.

## Recommended pattern

```rules
match /budget_months/{monthId} {
  function accountMemberIds(accountId) {
    return get(/databases/$(database)/documents/budget_accounts/$(accountId)).data.memberIds;
  }
  // existing month: its own members (memberIds array-contains me queries) or a member of its account
  // (accountId == X queries, used right after accepting an invitation to find the months to rewrite)
  allow read: if isAuthenticated() && (
    (resource == null && request.auth.uid in accountMemberIds(monthId.split('_')[0])) ||
    (resource != null && (
      request.auth.uid in resource.data.memberIds ||
      request.auth.uid in accountMemberIds(resource.data.accountId)
    ))
  );
  // accept / leave / remove rewrite every month in one batch with the account update;
  // getAfter() sees the account's new memberIds, and the repeated reads count once
  allow update: if isAuthenticated() &&
    request.auth.uid in getAfter(/databases/$(database)/documents/budget_accounts/$(resource.data.accountId)).data.memberIds &&
    request.resource.data.memberIds == getAfter(/databases/$(database)/documents/budget_accounts/$(resource.data.accountId)).data.memberIds;
}
```

The same shape applies to `budget_recurring/{accountId}` (there the id is the account id, so a single `get()` read of
the doc already works without a query). The client query for the accept flow is
`query(collection(db, 'budget_months'), where('accountId', '==', accountId))` — no `memberIds` filter, since the new
member is in none yet. The leave / remove flows' rules must also let a member who is being removed (or the owner
removing them) write months where `getAfter()` no longer lists the leaver; that design belongs to #253.

## Caveats

- Every access call is billed as a read (docs). A list query with an `accountId ==` filter needs the `get()` of one
  account doc; billing per query vs per result was not measured.
- Firestore cannot combine the two disjuncts for a query that has neither `accountId ==` nor
  `memberIds array-contains me`; such queries stay denied, as before.
- The 20-call budget is shared with every other `get()` / `getAfter()` / `exists()` of distinct documents in the same
  batch (for example `budget_keys`, invitation docs). Keep those under 20 distinct documents per batch.
