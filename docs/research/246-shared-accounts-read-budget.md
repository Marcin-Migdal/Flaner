# How many Firestore reads do shared accounts add on the Spark plan?

Research for issue #246 (map #149, shared budget accounts). Date: 2026-12-03. Code state: `origin/develop` at the time of writing.

## Answer in short

- A private user's typical full budget session (open, browse 6 months, Summary, Planner, one import) costs about **65 document reads**; a quick "check this month" visit about **12**. These are per page load: nothing budget-related survives a reload (see "Billing rules").
- Sharing does **not** multiply transaction reads by N. A month document is packed per *account* and carries every member in `memberIds`, so a member reads a shared account's month exactly like a private one: 1 read per account per month, whatever N is.
- What sharing adds per session is small and linear in N: member profiles (N−1), the shared category tree (1 per shared account), and an invitation check (0–1). With a lean design that is **+2 / +4 / +6 reads per session for N = 2 / 4 / 6** (about +3–9 %). A wasteful design (fresh public-key check of every member each session, a separate invitations query) gives +4 / +8 / +12.
- At ~2 sessions a day, a budget user costs ~130–150 reads a day, so the whole 50,000-read Spark quota covers roughly **330–380 daily active budget users** if the budget had the quota to itself. For Flaner's realistic audience (tens of users) shared accounts use well under 5 % of the quota. **It fits.**
- The risks are not N: they are realtime listeners on month documents, reload-heavy sessions (every reload re-pays the 12-month Summary), the "count all months" delete dialogs, and re-encrypting an account's history on member removal. Recommendations at the end.

## Billing rules that matter here

All from the official docs:

- **Spark quota:** 50K document reads, 20K writes, 20K deletes a day, "at the project-level, not at the app-level" ([Firebase pricing](https://firebase.google.com/pricing)). Quotas "reset around midnight Pacific time"; more quota only by enabling billing ([Firestore quotas](https://firebase.google.com/docs/firestore/quotas)).
- **Queries:** charged per document read to satisfy the query, and "a minimum charge of one document read for each query that you perform", even with no results ([Firestore pricing → Minimum charge for queries](https://firebase.google.com/docs/firestore/pricing#minimum-charge)). Index entries are not billed separately for queries with at most one range field, which covers `memberIds array-contains` + a `month` range ([same page, Index entry reads](https://firebase.google.com/docs/firestore/pricing)).
- **Realtime listeners:** "charged for a read each time a document in the result set is added or updated"; deletes are not charged; a listener disconnected for more than 30 minutes (persistence on) is billed like a brand-new query ([Firestore pricing → Listening to query results](https://firebase.google.com/docs/firestore/pricing#listens)).
- **Security rules:** "You are charged for reads that are necessary to evaluate your Cloud Firestore Security Rules" (`get()` / `exists()`), each dependent document once per request; listeners pay rule reads again on each result update and reconnect ([Firestore pricing → Security Rules](https://firebase.google.com/docs/firestore/pricing)).
- **Local cache does not save reads while online:** `getDoc` / `getDocs` "attempts to provide up-to-date data when possible by waiting for data from the server"; only `getDocFromCache` / `getDocsFromCache` read the cache alone ([JS SDK reference](https://firebase.google.com/docs/reference/js/firestore_.md)). Flaner enables `persistentLocalCache` (`packages/shared/src/firebase/firebase.ts:53-59`), but every budget endpoint uses `getDoc` / `getDocs`, so the IndexedDB cache only helps offline.

## Today's code: what one session reads

Budget queries never use `onSnapshot` (grep of `packages/planning/src/api/budget/endpoints.ts`; listeners exist only in community, splits, events, notifications and user profiles). Caching is TanStack Query in memory: most budget queries have `staleTime: Infinity` (months also `gcTime: Infinity`), so a value is read once per page load and again only after a write invalidates it (`packages/planning/src/hooks/api/queryKeys/budget.ts`). The global default is `refetchOnWindowFocus: false` (`packages/core/src/utils/createQueryClient/createQueryClient.ts:80`), except the locked-budget document, which refetches on every focus.

Reads per query (A = accounts, R = accounts with a recurring document):

| Query | Endpoint (endpoints.ts) | Reads |
|---|---|---|
| Locked budget (`budget_keys/{uid}`) | `getLockedBudget` :205 | 1, plus 1 per window focus |
| Profile | `getBudgetProfile` :414 | 1 |
| Category tree | `getBudgetCategories` :425 | 1 |
| Accounts (`memberIds array-contains`) | `getBudgetAccounts` :431 | A (min 1) |
| Rules | `getBudgetRules` :664 | 1 |
| Recurring (`memberIds array-contains`) | `getBudgetRecurring` :1433 | R (min 1) |
| One month (`memberIds array-contains` + `month` range) | `getBudgetTransactions` :756 | accounts with data that month (min 1) |
| Plan of a month | `getBudgetPlan` :1739 | 1 (a missing doc is still a read) |
| Last plan before (limit 1) | `getLastBudgetPlanBefore` :1704 | 1 |
| Account key fallback | `getAccountKey` :164 | 1 per account, only if a month query decrypts before the accounts query primes the key cache (race; worst case +A once per load) |
| Accounts with transactions (Settings) | `getBudgetAccountsWithTransactions` :466 | A (one limit-1 query each) |
| Delete category / delete account dialogs | `countBudgetCategoryTransactions` :1812, `countBudgetAccountTransactions` :475 | **every month document** of all accounts / of one account, `staleTime: 0` |

Each view's queries (`views/*`): Transactions = profile, accounts, categories, rules, month, recurring. Summary Overview = profile, accounts, categories, plan, recurring and **12 months** (`SUMMARY_BAR_MONTHS = 12`, `utils/budgetSummary/budgetSummary.ts:26`); Analysis reuses the same per-month keys. Planner = profile, accounts, categories, month, plan, recurring, last plan before. The Recurring tab and the import sheet load 12 months of history for suggestions (`hooks/useRecurringSuggestions`), sharing the per-month cache with Summary.

Import (`importBudgetTransactions` :848, `useImportPreview`): the preview reads each file account's months with `getDoc` per month (`getAccountTransactions` :795; a missing month also costs the rule's `get()` on the account, `firestore.rules:154-176`). The commit's `runTransaction` reads each touched month, each touched account's recurring document and the rules document, then writes; the month and recurring writes each pay one rule `get()` of the account. Afterwards the invalidation refetches the touched months, rules and recurring.

### Session totals for one private user

Assumptions: A = 3 accounts, each with transactions in every month; R = 2; a one-month statement for one account; views visited in this order in one page load.

| Step | New reads | Running total |
|---|---|---|
| Open budget → Transactions, current month | keys 1 + profile 1 + accounts 3 + categories 1 + rules 1 + month 3 + recurring 2 = **12** | 12 |
| Browse 5 more months back (6 in total) | 5 × 3 = **15** | 27 |
| Summary Overview (12 months, 6 already cached) | 6 × 3 + plan 1 = **19** | 46 |
| Planner | plan already cached; last plan before 1 + a planner month already cached = **~2** | 48 |
| Import one statement (suggestions history already cached) | preview 1–2 + rule `get()` 0–1 + commit reads ~3 + rule `get()`s on write ~1–2 + refetch (month 3, rules 1, recurring 2) = **~13–17** | **~61–65** |

Light session (open, look at this month, leave): **~12**. Summary as the first view instead: ~44. A reload in the middle repeats everything already read.

Per user per day, at ~2 sessions (one full, one light, plus focus refetches): **~80–130 reads**.

## Extra reads for a member of a shared account

The month, recurring and account documents already carry `memberIds` (ADR 0002 point 4), so the existing `array-contains` queries return the shared account's documents to every member with no new query. A member's account key would sit in the same account document's `wrappedKeys` map, so no extra read either. Rules reads stay as today: reads of existing documents check `resource.data.memberIds`; only writes and reads of missing month documents `get()` the account (once per request).

New reads the feature brings (S = shared accounts the user belongs to, usually 1):

| New read | When | Reads | N=2 | N=4 | N=6 |
|---|---|---|---|---|---|
| Member profiles (names, avatars): one `in` query on `users` (`getUserProfiles`, `packages/shared/src/api/users/endpoints.ts:60`) | once per page load when a member list or "categorized by" label is shown | N−1 | 1 | 3 | 5 |
| Shared category tree, one document per shared account | once per page load | S | 1 | 1 | 1 |
| Pending invitations | per page load if a separate query; 0 if delivered through the existing notifications listener | 0–1 | 0–1 | 0–1 | 0–1 |
| Members' public keys | lean: only when inviting, accepting or re-keying; wasteful: a trust check every session | 0 or N−1 | 0 / 1 | 0 / 3 | 0 / 5 |
| **Per session, lean** | | **N** | **2** | **4** | **6** |
| **Per session, worst case** | | **2N** | **4** | **8** | **12** |

Relative to the ~65-read full session: +3 % / +6 % / +9 % lean, up to +18 % worst case at N = 6. Relative to a light session (12) it is bigger in percent but tiny in absolute numbers.

Rare events, not per session:

- **Invite:** the invitee's public key (1) and a friendship check in the rules (`exists()` on the friendship, 1), plus writing the invitation and the account's `wrappedKeys` entry.
- **Accept:** the invitation and the account (2) plus rule `get()`s.
- **Remove a member with key rotation:** the expensive one. Re-encrypting the account's history under a new data key reads and writes every month document of the account (e.g. 36 months = 36 reads + 36 writes + rule `get()`s) and the remaining members' public keys (N−2). Rotating forward only (new key for new months, old months keep the old key) avoids that cost. Writes are the tighter Spark limit here (20K a day), not reads.
- **The delete-category and delete-account dialogs** already read every month of every account; a shared account's whole history is added to them.

### Realtime sync, if added

Today a member sees another member's edits only after a reload or after their own write invalidates the month. If live sync is wanted:

- A listener on the current month costs A reads up front, then 1 read per changed month document per other online member: a household of N doing W writes a day pays about (N−1) × W extra reads (N = 6, W = 30: ~150 a day). The rules on reads use `resource.data.memberIds`, so there are no rule `get()`s on updates.
- The trap is the 30-minute rule: a tab hidden for more than 30 minutes re-pays the whole result set on resume, and listening to 12 months (Summary) would re-pay 12 × A each time.
- Compared with the current cost model, one listener on the current month is affordable; listeners on ranges of months are not worth it.

## Does it fit Spark?

Per budget user per day, at ~2 sessions:

| | Private | Shared N=2 | N=4 | N=6 |
|---|---|---|---|---|
| Lean design | ~130 | ~134 | ~138 | ~142 |
| Worst case | ~130 | ~138 | ~146 | ~154 |

50,000 / ~140 ≈ **350 daily active budget users** if the budget had the whole quota. The quota is shared with the rest of Flaner (community, splits and events listeners, notifications, user profiles), so a realistic budget share of half gives ~170 daily active budget users. Flaner's realistic audience is friends and family, tens of users: under 5 % of the quota. Shared accounts fit comfortably; N is not the limiting factor at any member count a household reaches. A household of N members on one shared account even costs less than N people each keeping their own copy of the same transactions, because each month document is read once per member instead of being written and read N times.

What would break it: realtime listeners on month ranges, many reloads per session (each repeats ~45 reads of Summary), or automation reading all months.

## What is worth caching

1. **Member profiles and public keys:** one `in` query per page load, `staleTime: Infinity`. Read public keys only when inviting, accepting or re-keying; pin each member's key fingerprint once (e.g. inside the user's own encrypted budget profile) instead of re-fetching keys every session.
2. **Shared category tree:** `staleTime: Infinity` like today's `useGetBudgetCategoriesQuery`, invalidated by the user's own writes; another member's edit shows on the next page load.
3. **Invitations:** deliver them through the existing notifications listener (core) instead of a new query or listener.
4. **Month documents:** keep today's per-month TanStack keys and no listeners. If the quota ever gets tight, the biggest lever is past months: read them cache-first (`getDocsFromCache`, falling back to the server) or persist the TanStack cache, since the IndexedDB cache is already there but `getDocs` bypasses it while online. With shared accounts this needs a cheap staleness signal (another member may edit a past month), so do it only when measured usage asks for it.
5. **If live sync is wanted,** one listener on the current month only, never on Summary's 12-month range.
6. **Delete-dialog counts** (`staleTime: 0`, all months): fine at today's volumes, but they are the first place to cap or cache if shared histories grow.

## Sources

- Firestore pricing: https://firebase.google.com/docs/firestore/pricing
- Firebase plans and Spark quotas: https://firebase.google.com/pricing
- Firestore quotas and limits: https://firebase.google.com/docs/firestore/quotas
- Firestore JS SDK reference (`getDoc`, `getDocs`, `getDocsFromCache`): https://firebase.google.com/docs/reference/js/firestore_.md
- Code: `packages/planning/src/api/budget/endpoints.ts`, `packages/planning/src/hooks/api/query/*`, `packages/planning/src/hooks/api/queryKeys/budget.ts`, `packages/planning/src/views/*`, `packages/planning/src/hooks/useRecurringSuggestions/useRecurringSuggestions.ts`, `packages/shared/src/firebase/firebase.ts`, `packages/shared/src/api/users/endpoints.ts`, `firestore.rules` (budget_months, budget_recurring)
- ADR `docs/adr/0002-budget-data-encrypted-and-packed-per-month.md`
