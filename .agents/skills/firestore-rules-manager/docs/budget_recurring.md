# budget_recurring/{accountId}

Budget recurring transactions (MFE `planning`, Budget; ADR 0002; #180): one document per account that has recurring transactions or dismissed Recurring suggestions (#225), id = the account id. Readable: `accountId`, `memberIds`. Every recurring transaction of the account (payee, category, amounts, repeat rule, matched occurrences) and each member's grouping keys of the suggestions they marked Not recurring (`memberDismissedKeys`, optional) are one AES-GCM ciphertext in `payload`, encrypted with the account key and bound to the document path. A document holding only dismissals (no recurring transaction) is valid; it is deleted only once it holds neither. Occurrences are computed from the repeat rule on the client; only matches (due date → transaction) are stored. `memberIds` copies the account's members, in their order (more than one on a Shared account, ADR 0003). On a shared account each recurring transaction keeps its category, its matches (`occurrences`, `unlinked`) and its exclusion (`excluded`, #264) per member inside the payload (`members: { [uid]: … }`, #280): each member matches with their own categories. Excluding one, or a new match of an excluded one, also excludes the matched transactions in their month documents (the viewer's own entry), in the same `runTransaction`. Only the budget API module `packages/planning/src/api/budget` reads and writes it; every write goes through `runTransaction`, together with the month documents whose transactions it matches.

Shared accounts (#149, ADR 0003): R2 is implemented (#280), R1's pending invitee (listing and joining in the accept batch) too (#281), the departing member's rewrite too (#284), a locked reset's too (#288).

## Invariants
- **R1** Only members read, update and delete the document; a document that does not exist yet can be read (inside a transaction) only by a member of its account. A user with a pending invitation to the account may also read it (query `accountId == X`) and change only its `memberIds` (joining in the accept batch, R2 holds it to the account's; the rule does not check the invitation itself: R2 requires the caller in the account's `memberIds` after the write, which only A6 lets a non-member reach).
- **R2** On create and update, `memberIds` equals the account's `memberIds` after the write (`getAfter(budget_accounts/{accountId})`, same order) and contains the caller. On update the caller may instead be a member before the write, of the document and of the account (a leaving Co-owner, #284, as M2). A locked reset (#288) takes the same path rewriting only `memberIds` (the payload untouched: the user has no account key; the next member to unlock strips their entries, A8).
- **R3** The id is the account id: `accountId` matches it, so it never changes.
- **R4** The doc is a fixed envelope: exactly the schema fields, with the documented types and sizes. `payload` stays below 900,000 bytes, which the client checks before writing (`errors.budget.recurringTooLarge`). Content (rules, amounts, matches) is checked on the client.

## Schema
| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `accountId` | string | ✓ | the account; equals the doc id (R3) |
| `memberIds` | string[] | ✓ | `==` the account's `memberIds` (R2) |
| `payload` | Bytes (≤ 900,000) | ✓ | `BudgetRecurringPayload` (recurring transactions with their matches; optional `memberDismissedKeys`: each member's dismissed Recurring suggestions, counted in the size check), account key, 12-byte IV ‖ AES-GCM |

**TS type:** `packages/planning/src/api/budget/types.ts#BudgetRecurringDoc`

## Write flows
| Flow | Endpoint | Writes | Atomic |
| --- | --- | --- | --- |
| Make recurring | `packages/planning/src/api/budget/endpoints.ts#makeBudgetTransactionRecurring` | get `budget_recurring/{accountId}` (missing on the first one) and the account's months up to the end of next month, then set `budget_recurring/{accountId}` | ✅ transaction |
| Add as recurring from a Recurring suggestion (#225) | `packages/planning/src/api/budget/endpoints.ts#addBudgetRecurringFromSuggestion` | get `budget_recurring/{accountId}` (missing on the first one) and the account's months from the suggestion's newest occurrence up to the end of next month, then set `budget_recurring/{accountId}` with the new recurring transaction (its occurrences are the suggestion's transactions, linked by hand) | ✅ transaction |
| Import with Recurring? toggles (#226) | `packages/planning/src/api/budget/endpoints.ts#importBudgetTransactions` | in the import's transaction, after its match updates: get `budget_recurring/{accountId}` of each toggled suggestion's account (missing on the first one) and the account's months up to the end of next month, then set it with one new recurring transaction per toggle (its occurrences are the suggestion's stored and imported transactions, linked by hand), with the month documents | ✅ transaction |
| Not recurring: dismiss a Recurring suggestion (#225) | `packages/planning/src/api/budget/endpoints.ts#dismissBudgetRecurringSuggestion` | get `budget_recurring/{accountId}` (missing when the account has no recurring transaction yet), then set it with the key added to the user's `memberDismissedKeys` (no write when already dismissed) | ✅ transaction |
| Edit rule / stop / delete a recurring transaction; Planner Link / Unlink of an occurrence (#182) | `packages/planning/src/api/budget/endpoints.ts#updateBudgetRecurringRule`, `#stopBudgetRecurring`, `#deleteBudgetRecurring`, `#linkBudgetRecurringOccurrence` (also gets the linked transaction's month), `#unlinkBudgetRecurringOccurrence` | get `budget_recurring/{accountId}` (+ months for re-matching on edit), then set it, or delete it once the last one is gone and it holds no dismissed suggestion keys | ✅ transaction |
| Exclude / Include a recurring transaction (#264) | `packages/planning/src/api/budget/endpoints.ts#setBudgetRecurringExcluded` | get `budget_recurring/{accountId}` and the months of its matched transactions, then set it with the viewer's `excluded`; on Exclude also set those months with the matched transactions excluded for the viewer. Any write here whose matching gains a match of an excluded recurring transaction (edit rule, Link, transaction writes below) sets that transaction's month the same way | ✅ transaction |
| Match updates on add / import / edit / move / delete of transactions | `packages/planning/src/api/budget/endpoints.ts#addBudgetTransaction`, `#importBudgetTransactions`, `#updateBudgetTransactions`, `#deleteBudgetTransactions` | get `budget_recurring/{accountId}` of every touched account (missing for accounts without recurring transactions) and the months within 14 days of the touched days; set it when its matches changed, with the month documents (see `budget_months.md`) | ✅ transaction |
| Delete a category (Settings → Categories) | `packages/planning/src/api/budget/endpoints.ts#deleteBudgetCategory` | get `budget_recurring/{accountId}` with the account's months; set it when a recurring transaction uses the category (moved to the replacement or uncategorized, matches kept) | ✅ one transaction per account |
| Accept an invitation (invitee) | `packages/planning/src/api/budget/endpoints.ts#acceptBudgetInvitation` | update `memberIds` (`arrayUnion(me)`), with the account (see `budget_accounts.md`) | ✅ batch |
| Leave (Co-owner) / remove a member (owner) | `packages/planning/src/api/budget/endpoints.ts#leaveBudgetAccount` / `#removeBudgetAccountMember` | update `memberIds` (without the uid) and `payload` (re-encrypted without the uid's per-member entries) of the document of the account, with the account (see `budget_accounts.md`) | ✅ batch |
| Reset budget | `packages/planning/src/api/budget/endpoints.ts#resetBudget` | unlocked: first the leave of every shared account (its docs rewritten without the user, kept for the others); locked, the leave rewrites only `memberIds` (payload untouched; the next member to unlock strips the user's entries, see `budget_accounts.md`); then delete every `budget_recurring` doc where `memberIds array-contains me`, with every other budget document of the user; `budget_keys/{me}` in the last batch (see `budget_accounts.md`) | ⚠️ batches of 500 (keys last, so a failed reset stays locked and can be retried) |
| Delete an account (cascade) | `packages/planning/src/api/budget/endpoints.ts#deleteBudgetAccount` | get `budget_recurring/{id}`, then delete it (if it exists) in the batch that deletes `budget_accounts/{id}` | ⚠️ batches of 500, account last |

## Queries
| Query | Endpoint | Allowed by |
| --- | --- | --- |
| `budget_recurring` where `memberIds array-contains me` | `getBudgetRecurring`, `resetBudget`, `deleteBudgetCategory` | read: member |
| `get budget_recurring/{accountId}` (missing doc, inside a transaction) | every write flow above | read: member of `budget_accounts/{accountId}` |
| `budget_recurring` where `accountId == id` | `acceptBudgetInvitation` | read: a pending invitee of the account (R1) |
| `get budget_recurring/{accountId}` | `deleteBudgetAccount` | read: member (existing) / member of the account (missing) |

## Access matrix
| Actor \ operation | read / query `memberIds array-contains me` | read missing doc | create (`memberIds ==` the account's, caller a member, valid) | create on another user's account | update (valid) | write invalid envelope / id mismatch / oversized | delete |
| --- | --- | --- | --- | --- | --- | --- | --- |
| unauthenticated | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| non-member | ❌ | ❌ | – | ❌ | ❌ | ❌ | ❌ |
| member | ✅ | ✅ | ✅ | – | ✅ | ❌ | ✅ |
| pending invitee | ✅ query `accountId == X` | ❌ | – | ❌ | ✅ only `memberIds`, joining with the account (A6) | ❌ | ❌ |

## Known gaps
None.

## Rules
```rules
// ==========================================
// BUDŻET: TRANSAKCJE CYKLICZNE (BUDGET_RECURRING)
// ==========================================
match /budget_recurring/{recurringId} {
  function isRecurringAccountMember(accountId) {
    return request.auth.uid in get(/databases/$(database)/documents/budget_accounts/$(accountId)).data.memberIds;
  }

  // R2 + R3 + R4: the account's members, id == accountId, fixed envelope
  function isValidBudgetRecurring() {
    let data = request.resource.data;
    return data.keys().hasOnly(['accountId', 'memberIds', 'payload']) &&
    data.keys().hasAll(['accountId', 'memberIds', 'payload']) &&
    data.accountId is string && data.accountId == recurringId &&
    data.payload is bytes && data.payload.size() <= 900000 &&
    data.memberIds == getAfter(/databases/$(database)/documents/budget_accounts/$(data.accountId)).data.memberIds;
  }

  // A pending invitee of the document's account (they list its document to join it in the accept batch)
  function isBudgetRecurringInvitee() {
    return exists(/databases/$(database)/documents/budget_invitations/$(resource.data.accountId + '_' + request.auth.uid));
  }

  // R1: an existing document by its members or a pending invitee of its account; a missing one (first recurring
  // transaction) by the account's members
  allow read: if isAuthenticated() && (
    (resource == null && isRecurringAccountMember(recurringId)) ||
    (resource != null && (request.auth.uid in resource.data.memberIds || isBudgetRecurringInvitee()))
  );
  allow create: if isAuthenticated() && isValidBudgetRecurring() && request.auth.uid in request.resource.data.memberIds;
  // R1 + R2: by its members (a leaving one rewrites it without themselves); a joining invitee changes only `memberIds`
  // (R2 holds them to the account's after the write)
  allow update: if isAuthenticated() && isValidBudgetRecurring() && (
    // A member who stays, or one leaving in this batch (a member of the account before it: a former member left
    // on a stale copy is not)
    (request.auth.uid in resource.data.memberIds &&
      (request.auth.uid in request.resource.data.memberIds || isRecurringAccountMember(recurringId))) ||
    (request.auth.uid in request.resource.data.memberIds &&
      request.resource.data.diff(resource.data).affectedKeys().hasOnly(['memberIds']))
  );
  allow delete: if isAuthenticated() && request.auth.uid in resource.data.memberIds;
}
```

## Tests
- `firestore-tests/budget/budget_recurring.spec.ts` — the member creates the document in a transaction (reading the missing doc first), reads, updates and deletes it; member-only query (load, reset); reading a missing document of an own vs a foreign account; other or extra members denied; both members of a shared account write its document with the account's `memberIds` (any other copy denied); a document on another user's account denied; id / `accountId` mismatch denied; invalid envelope (readable field, wrong types, oversized payload) denied; non-members / anonymous denied; a pending invitee lists the account's document and joins it in the accept batch, changing only `memberIds`; a leaving Co-owner rewrites them (`memberIds` and `payload`) without themselves in the leave batch, the owner rewrites them without a removed member; a member cannot drop themselves while staying on the account, and an outsider or a former member left on a stale copy cannot rewrite them. A member leaving in a locked reset rewrites only `memberIds`, the payload untouched.
- `packages/planning/src/api/budget/endpoints.emu.spec.ts` — dismissing a suggestion persists and reads back, also without an existing document, and deleting the last recurring transaction keeps the dismissals; add as recurring from a suggestion starts on the oldest transaction, takes the newest one's category and stores every transaction as an occurrence that automatic re-matching keeps; an import with a toggled suggestion creates its recurring transaction from the stored and imported transactions in the same write, an import without toggles creates none, and an import whose toggled group is already recurring fails as a whole; make recurring stores no readable payee or amount and matches the account's later transactions; deleting and re-dating a matched transaction update the matches and keep the recurring transaction; adding a transaction matches it; edit rule, stop and delete; manual link / unlink survive automatic re-matching and a deleted linked transaction frees its occurrence; a category delete moves its category and keeps the matches; Reset budget and deleting an account remove the document; another user denied.
