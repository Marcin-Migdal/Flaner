# Dashboard widgets: how many Firestore reads each one costs

Research for #386 (part of the wayfinder map #363). Date: 2026-12-23. Code state: `develop` at `c1eea287`. Read-only analysis: no Firebase project was queried, so every user profile and total below is an estimate built from the code and the official billing rules.

## Conclusion

**A full dashboard fits the Spark plan if the widgets show summaries, not whole views.** With contents chosen carefully, opening Start costs about **44 reads** for a typical user and **205** for a heavy one. Copying the content of today's views costs about **112** and **564**. The quota is 50,000 reads a day for the whole project.

- Three things make a dashboard expensive: the 12-month bars of the Budget Summary (36–72 reads), friend and participant profiles (one read per person), and anything that needs a query per row (pending settlements, last prints, group members).
- Everything the eight widgets need in their basic form is already returned by an existing endpoint. No summary document is needed. Two cheaper queries are worth adding: active spools only, and a count of friends.
- The notifications listener already runs on every page. It delivers unread requests and invitations at no extra cost.
- While the Budget is locked, nothing financial can be shown. A locked widget costs one read. There is also a structural problem: the unlocked key lives inside the `planning` app and is lost when the user goes to Start (see [Budget while locked](#budget-while-locked)).

Reads per cold open of Start, as typical / heavy:

| Widget | Cheap | Costly | Not sensible |
|---|---|---|---|
| **Friends** | Received requests (1 / 5), number of friends with a new `count()` query (1 / 1) | The full friend list with avatars (20 / 120) | Presence or activity of friends: the data does not exist |
| **Groups** | The user's groups with name and picture (8 / 42), invitations to the user (2 / 3) | Join requests waiting in managed groups (3 / 15) | Member lists, avatars or member counts for every group |
| **Calendar** | Events, slots, votes, "you have not voted", next finalized date (5 / 60) | Participant names and avatars (8 / 40 more) | Per-event live profile listeners |
| **Splits** | The user's balance in every split group (3 / 20) | Names of who owes whom (7 / 40 more) | Pending settlements or latest expenses through today's per-group queries (27 / 820 more) |
| **Spooler** | Active spools with the weight left, "running low" (6 / 20, new query) | All spools, as today's hook reads them (10 / 120) | Last print of every spool (12 / 40 more), full print history |
| **Budget Summary** | This month against the previous one (15 / 33) | The 12-month bars (45 / 93) | Analysis over all history, live updates |
| **Budget Transactions** | Latest transactions of this month, number to review (9 / 21) | Reaching back to earlier months to fill the list (3 / 6 more per month) | Any transaction data while locked |
| **Budget Planner** | Limits and progress for this month (12 / 27) | Nothing significant | Plans for several months at once |

The three Budget rows are not additive: they share one cache. All three together cost 15 / 33 with two months of data, and 45 / 93 with twelve.

## Assumptions

No usage data was available, so these two users are invented. The counts scale linearly, so other sizes are easy to work out.

| | Typical | Heavy |
|---|---|---|
| Unread notifications | 2 | 20 |
| Friends / received friend requests | 10 / 0 | 60 / 5 |
| Groups (of which private) / group invitations | 3 (2) / 0 | 15 (12) / 3 |
| Groups whose join requests the user manages | 1 | 5 |
| Events, including past ones / distinct participants | 5 / 8 | 60 / 40 |
| Split groups / distinct people / settlements per group | 3 / 7 / 8 | 20 / 40 / 40 |
| Spools (of which active) | 10 (6) | 120 (20) |
| Budget accounts (A) / with recurring transactions (R) | 3 / 2 | 6 / 5 |
| Distinct members of shared accounts, the user included (M) | 0 | 6 |

Every account is assumed to have transactions in every month. A = 3 and R = 2 match the earlier study on the `research/246-shared-accounts-read-budget` branch.

A **cold open** means the page is loaded and the same queries have not run on this device in the last 30 minutes. All totals are for cold opens.

## Billing rules that matter

- **Quota.** 50,000 document reads, 20,000 writes and 20,000 deletes a day, plus 10 GiB of outbound transfer a month. Daily quotas "reset around midnight Pacific time" ([Firestore quotas](https://firebase.google.com/docs/firestore/quotas)). They apply per project, not per user ([Firebase pricing](https://firebase.google.com/pricing)). DEV and PROD are separate projects.
- **Over the quota.** The project cannot buy more reads without enabling billing ([quotas](https://firebase.google.com/docs/firestore/quotas)). The plans page says that exceeding a monthly no-cost limit shuts the product off for the rest of the month ([pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)). It does not spell out the daily case; the daily reset suggests that reads fail until midnight Pacific time.
- **Queries.** One read per returned document, and at least one read per query even when it returns nothing ([pricing, minimum charge](https://firebase.google.com/docs/firestore/pricing#minimum-charge)). Index entries are free for queries with at most one range field, which covers every query below.
- **Listeners.** One read per document at the start, then one per added or changed document. With offline persistence on, a listener disconnected for more than 30 minutes is billed as a brand-new query ([pricing, listens](https://firebase.google.com/docs/firestore/pricing#listens)).
- **Security rules.** Every document that `get()` or `exists()` must read is billed, once per dependent document per request. A listener pays again each time its results change and each time the device reconnects ([pricing](https://firebase.google.com/docs/firestore/pricing)).
- **`count()`.** One read per batch of up to 1,000 index entries ([pricing](https://firebase.google.com/docs/firestore/pricing)).

## What is read at app start

| Read | Where | Typical / heavy |
|---|---|---|
| Own profile `users/{uid}` | `packages/shared/src/context/AuthContext/AuthContext.tsx:87` | 1 / 1 |
| Unread notifications (**live**, no limit) | `packages/core/src/api/notifications/endpoints.ts:18`, mounted by the shell in `packages/core/src/components/ShellLayout/ShellLayout.tsx:86` | 2 / 20 |
| **Baseline** | | **3 / 21** |

Start itself reads nothing today: `packages/core/src/pages/HomeView/HomeView.tsx` is a static list of links. No widget's data is loaded at start, apart from what notifications carry.

The unread notifications include friend requests, group invitations, event invitations, reopened events, pending settlements and Budget invitations (`packages/shared/src/api/notifications/types.ts`). They are a free source for "waiting for you", with one gap: a notification that was read but not answered leaves this list, while the request itself is still open.

### Caching

- **TanStack Query.** The host owns one `QueryClient` (`packages/core/src/App.tsx:14`), and the library is a federation singleton (`vite.federation.ts:8`). A widget that uses an app's own query key therefore shares its cache with that app. The cache is in memory and is lost on reload. The defaults are `refetchOnWindowFocus: false` and no `staleTime` (`packages/core/src/utils/createQueryClient/createQueryClient.ts:80`), so a query without its own `staleTime` runs again every time its component mounts.
- **Live queries.** `useRealtimeQuery` runs a first fetch and a listener on the same query (`packages/shared/src/hooks/useRealtimeQueryData/useRealtimeQueryData.ts:72`). This is not billed twice: in the installed SDK (`@firebase/firestore` 4.17.2), `getDocs` is itself a short listener, and equal queries that run at the same time share one server request (`eventManagerListen`).
- **Firestore persistence.** It is on, in IndexedDB with multi-tab support (`packages/shared/src/firebase/firebase.ts:54`), except on emulators. While online, `getDocs` still waits for the server ([SDK reference](https://firebase.google.com/docs/reference/js/firestore_.md)), so the cache does not make reads free.
- **Opening again within 30 minutes.** For listeners, the documented rule implies that only changes are billed. The SDK stores a resume token per query and `getDocs` uses the same path, so a reload within 30 minutes should also be cheaper for one-off queries. That second part is an inference from the SDK source; it is not documented or measured. The totals below do not rely on it.

## Friends

| Data | Hook → endpoint | Live | Reads | Typical / heavy |
|---|---|---|---|---|
| Friend ids | `useGetFriendsListRealtimeQuery` → `packages/community/src/api/users/endpoints.ts:149,154` | yes | friends | 10 / 60 |
| Names and avatars | `useGetUsersRealtimeQuery` → `packages/shared/src/api/users/endpoints.ts:60,69` | yes | friends | 10 / 60 |
| Received requests | `useGetReceivedFriendRequestRealtimeQuery` → `packages/community/src/api/users/endpoints.ts:199,212` | yes | requests, at least 1 | 1 / 5 |
| **As in today's view** | | | | **21 / 125** |

The rules read no extra documents (`firestore.rules:517,841,858`).

- A request already stores the sender's name and avatar (`packages/community/src/api/users/endpoints.ts:41-50`), so showing requests needs no profile reads.
- The friend document deliberately holds no copy of the profile (invariant F4 in `users.md`), so every friend shown costs two reads.
- **New query:** `getCountFromServer` on `friendships` gives the number of friends for one read. A few newest friends (`orderBy createdAt`, `limit 6`) would cost 12 reads and need no composite index.

**Lean content (requests and count): 2 / 6.**

## Groups

| Data | Hook → endpoint | Live | Reads | Typical / heavy |
|---|---|---|---|---|
| Own memberships | `useGetUserGroupsQuery` → `packages/community/src/api/groups/endpoints.ts:225,515` | yes | groups | 3 / 15 |
| Each group document | same, one listener per group (`:547-563`) | yes | groups | 3 / 15 |
| Rule: `exists()` on own membership, private groups only | `firestore.rules:534-538` | – | private groups | 2 / 12 |
| Invitations to the user | `useGetUserGroupInvitationsQuery` → `endpoints.ts:413,434` | yes | invitations, or 2 when there are none | 2 / 3 |
| **As in today's view** | | | | **10 / 45** |

- With no invitations, the endpoint also tries a second, collection-group query (`endpoints.ts:424-427,444`), so "nothing" costs 2 reads, or 3 if the listener and the first fetch each trigger it.
- **Join requests** need one listener per managed group (`useGetGroupRequestsQuery`), and the rule reads the user's membership and the group (`firestore.rules:49-55,613`). That is up to 2 rule reads plus at least 1 for the query: 3 / 15. The widget would also need the user's role, which `getUserGroups` reads and then drops.
- **Member counts** are not stored on the group. A `count()` costs 2 reads per group with its rule check. A full member list costs one read per member plus one per profile.

## Calendar (Scheduler)

| Data | Hook → endpoint | Live | Reads | Typical / heavy |
|---|---|---|---|---|
| All the user's events with slots and votes | `useGetUserSchedulerEventsRealtimeQuery` → `packages/planning/src/api/events/endpoints.ts:111,121` | yes | events | 5 / 60 |
| Participant names and avatars | `useGetEventParticipantsProfilesQuery` → `packages/planning/src/api/participants/endpoints.ts` | no | distinct people | 8 / 40 |
| **With people** | | | | **13 / 100** |

The rules read no extra documents (`firestore.rules:484`). One event document answers most questions: next finalized date, the voting deadline, whether the user has voted, and the leading slot.

- The query has **no date filter**, so past events are read forever and the cost grows with the account's age.
- "Upcoming only" cannot be queried today, because the dates sit inside the `proposedDates` array. It would need a new field (for example the last slot's end date), a composite index with `participants`, a rules change and a backfill of existing events. For the heavy user, with about 8 upcoming events, it would cut 60 reads to 8. For the typical user it saves almost nothing, so it can wait.
- Every vote is one more read for each participant who has Start open.

## Splits

| Data | Hook → endpoint | Live | Reads | Typical / heavy |
|---|---|---|---|---|
| Split groups with balances | `useGetUserSplitGroupsRealtimeQuery` → `packages/planning/src/api/splits/endpoints.ts:107,112` | yes | split groups | 3 / 20 |
| People's names | `useSplitGroupMembers` → `getUserProfiles` | no | distinct people | 7 / 40 |
| **With people** | | | | **10 / 60** |

The rules read no extra documents (`firestore.rules:699`). `balances`, `pairBalances` and `totalSpent` are stored on the group document (`packages/planning/src/api/splits/types.ts`), so "you owe / you are owed" is the cheapest useful content of all eight widgets. Amounts are kept per currency. A single total would need exchange rates, which come from an external API and cost no Firestore reads. Settled groups are read as well.

- **Pending settlements** are not on the group document. `getGroupSettlements` (`endpoints.ts:352`) reads every settlement of a group, plus one rule read (`firestore.rules:745`): 27 / 820 across all groups. That is not sensible on Start.
- Cheaper ways: use the unread `split_settlement_pending` notifications (no cost, with the gap described above), or add a collection-group query on `settlements` by `receiverId` and `status`. The query costs one read per pending settlement (at least 1), and needs a collection-group index and a new read rule.

## Spooler

| Data | Hook → endpoint | Live | Reads | Typical / heavy |
|---|---|---|---|---|
| All spools, finished ones included | `useGetSpoolsQuery` → `packages/tools/src/api/spools/endpoints.ts:28` | no | spools | 10 / 120 |
| Last print of a spool | `useGetLastSpoolPrintQuery` → `endpoints.ts:120` | no | 2 per spool (print and rule) | 12 / 40 for active spools |

The spool query reads no extra documents in the rules (`firestore.rules:778`); prints read their spool (`:784-785`). A spool holds its name, colour, starting weight and weight left, so "running low" needs nothing else.

- **New query:** adding `isFinished == false` reduces the cost to active spools, 6 / 20. Two equality filters should need no composite index: the templates endpoint already uses the same shape (`packages/tools/src/api/templates/endpoints.ts:52-55`). It needs its own query key.
- `useGetSpoolsQuery` has no `staleTime`, so it runs again on every return to Start. A widget should set one, for example five minutes.

## Budget

All Budget queries are one-off fetches with `staleTime: Infinity`, except the stored keys. There are no listeners, by decision (ADR 0003). Months are packed per account (ADR 0002), so a month costs one read per account, whatever the number of transactions.

| Data | Endpoint in `packages/planning/src/api/budget/endpoints.ts` | Reads | Typical / heavy |
|---|---|---|---|
| Stored keys | `getLockedBudget` `:278` | 1, and 1 per window focus | 1 / 1 |
| Profile | `getBudgetProfile` `:577` | 1 | 1 / 1 |
| Accounts | `getBudgetAccounts` `:625` | A | 3 / 6 |
| Members of shared accounts | same, `:642-647` | M | 0 / 6 |
| Category tree | `getBudgetCategories` `:585` | 1 | 1 / 1 |
| **Shared base** | | | **6 / 15** |
| One month of transactions | `getBudgetTransactions` `:1597` | A, at least 1 | 3 / 6 |
| Plan of a month | `getBudgetPlan` `:2750` | 1 | 1 / 1 |
| Recurring transactions | `getBudgetRecurring` `:2352` | R, at least 1 | 2 / 5 |
| Latest earlier plan, only when the month has none | `getLastBudgetPlanBefore` `:2715` | 1 | 0–1 |
| Categorization rules | `getBudgetRules` `:1435` | 1 | 1 / 1 |

Queries on existing documents read nothing extra in the rules, because membership is on the document itself (`firestore.rules:184,335-338,370-373,446-449`).

| Widget alone | Content | Typical / heavy |
|---|---|---|
| **Transactions** | base + this month | 9 / 21 |
| **Planner** | base + this month + plan + recurring | 12 / 27 |
| **Summary, lean** | base + this and the previous month + plan + recurring | 15 / 33 |
| **Summary, like today's view** | base + 12 months (`packages/planning/src/utils/budgetSummary/budgetSummary.ts:26`) + plan + recurring | 45 / 93 |
| **All three, lean** | shared cache | **15 / 33** |
| **All three, 12 months** | shared cache | **45 / 93** |

- The first Budget widget pays for the base; the second and third are almost free, provided they use the existing hooks and keys. With the lean Summary on the dashboard, Transactions and Planner add nothing.
- Transactions needs the rules document (+1) only to suggest categories, and recurring data only to mark recurring rows. The widget can skip both.
- Small extras are possible: an account key is read separately if a month arrives before the accounts (up to +A, `:237-246`), and a shared transaction without the viewer's entry loads the viewer's rules and categories (`:1508`).
- The recurring sync for shared accounts runs behind the Budget gate (`packages/planning/src/components/BudgetGate/BudgetGate.tsx:16`). If a widget reuses the gate, Start will trigger it. It can load more months, and it can write.
- A summary document is not worth building. The lean Summary needs only 2 × A month documents. Categories are per member, so another member's edit could not update the user's summary, and it would add writes and another encrypted document to keep correct.

### Budget while locked

The database holds amounts, payees, categories, limits, account names and recurring transactions only as ciphertext (ADR 0002). Nothing financial can be shown without the key, and reading those documents while locked would waste reads.

| State | What the widget can show | Reads |
|---|---|---|
| Budget never set up | An invitation to set it up | 1 (stored keys) |
| Locked | A lock, the widget's name, an unlock action | 1 (stored keys) |
| Locked, with an account invitation | "You have an account invitation", without the account name | 0 more, from unread notifications |
| Remembered device | Full content; the key opens by itself from IndexedDB | 1, then as above |

The readable fields (number of accounts, shared or not, currency, which months exist) are technically available, but they cost reads and say nothing useful. Keeping the last known amounts in plain text on the device for the locked state would defeat ADR 0002, so it should be ruled out.

**The unlocked budget does not reach Start today.** The key is held by `BudgetProvider`, which is mounted inside the `planning` app (`packages/planning/src/App.tsx:10`) and holds it in component state (`packages/planning/src/context/BudgetContext/BudgetContext.tsx:14`). Leaving `planning` unmounts it. A user who typed the passphrase without "Remember this device" would find the widgets locked again on Start. Each widget exposed on its own would also need a provider, so three widgets could ask for the passphrase three times. The three widgets need one session shared with the Budget pages. This belongs to the widget-loading decision.

## Total for a full dashboard

| | Existing hooks: typical / heavy | Lean: typical / heavy | Lean content |
|---|---|---|---|
| App start | 3 / 21 | 3 / 21 | unchanged |
| Friends | 21 / 125 | 2 / 6 | requests and a count |
| Groups | 10 / 45 | 10 / 45 | groups and invitations |
| Calendar | 13 / 100 | 5 / 60 | events without people |
| Splits | 10 / 60 | 3 / 20 | own balances without people |
| Spooler | 10 / 120 | 6 / 20 | active spools |
| Budget (three widgets) | 45 / 93 | 15 / 33 | two months |
| **Per cold open** | **112 / 564** | **44 / 205** | |

"Existing hooks" leaves out the contents marked as not sensible. Adding join requests, all settlements and last prints would raise it to 154 / 1,439. Adding the "upcoming only" events field and the pending settlements query to the lean version would bring the heavy user from 205 to 154.

### Against the Spark quota

The table assumes four cold opens a day per user and the whole quota spent on Start.

| Version | Cold opens per day in 50,000 reads | Users per day at four opens |
|---|---|---|
| Existing hooks, typical | 446 | about 111 |
| Existing hooks, heavy | 88 | about 22 |
| **Lean, typical** | **1,136** | **about 284** |
| **Lean, heavy** | **243** | **about 61** |

The rest of the app uses the same quota, so half of these numbers is a safer plan: about **140 typical users a day** for the lean dashboard, or 55 with the existing hooks. The usage alert fires at 40,000 reads in 24 hours (`.agents/docs/observability.md`).

One typical user opening the full dashboard four times uses about 0.9 % of the daily quota with existing hooks, and 0.35 % with lean content. For tens of users both fit. The lean version matters because Start is the most visited view and because heavy users cost five times more.

**Outbound transfer** can matter as much as reads for the 12-month Summary. ADR 0002 puts about 2,000 transactions in 1 MB, or roughly 0.5 KB each. With an assumed 50 transactions per account per month, 36 month documents are about 0.9 MB, and 10 GiB a month then allows only about 390 such opens a day. Two months are about 150 KB. This is a rough estimate.

## Recommendations for the widget decisions

1. Reuse the apps' own hooks and query keys, so that moving between Start and an app does not add queries.
2. Give the Budget Summary widget two months. Offer the 12-month bars only in the largest size, if at all, and load them only when that size is used.
3. Show people as a detail, not a default. The same person may be a friend, a participant and a split partner, and today each app fetches the profile under its own key. If widgets show many avatars, one shared profile cache in `shared` would remove most of the repeats.
4. Mount a widget's queries only when the widget is on the dashboard. A hidden or removed widget should cost nothing. Loading widgets below the fold when they are scrolled into view is a cheap further saving.
5. Prefer one-off fetches with a `staleTime` for widgets that do not need to be live. Phones suspend background tabs, and after 30 minutes every listener on Start is billed again in full.
6. Do not add listeners to Budget data, and do not run a query per row.

## Not verified

- Real usage: the user profiles, the four opens a day and the transaction counts are assumptions. Firebase console figures for PROD would replace them.
- Actual billing: nothing was measured. The rule reads follow the order of conditions in the rules, on the assumption that a condition already satisfied stops further reads.
- That one-off queries repeated within 30 minutes are billed only for changes (inferred from the SDK source).
- That a single-document read of a missing document, such as a month without a plan, is billed as one read. It is counted that way here.
- What Spark does exactly when a daily quota runs out: the documentation describes only the monthly case.
- The proposed new queries were not run. Because the emulator does not enforce composite indexes, they must be tested on DEV.
