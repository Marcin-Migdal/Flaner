# budget_months/{monthId}

Budget transactions (MFE `planning`, Budget; ADR 0002): one document per account and calendar month, id `{accountId}_{YYYY-MM}`. Readable: `accountId`, `memberIds`, `month`. Every transaction of that account and month (payee, amounts, categories…) is one AES-GCM ciphertext in `payload`, encrypted with the account key and bound to the document path. `memberIds` copies the account's members, in their order (more than one on a Shared account, ADR 0003). Each transaction and split-off keeps its category, confirmation and exclusion per member inside the payload (`members: { [uid]: … }`, #280); a private account holds only its member's entry (#288). Only the budget API module `packages/planning/src/api/budget` reads and writes it; every write goes through `runTransaction`. Every write that adds, edits, moves or deletes a transaction also re-matches the account's recurring transactions in the same transaction: it reads the account's `budget_recurring` document and the months within 14 days of the touched days (see `budget_recurring.md`).

Shared accounts (#149, ADR 0003): M2 is implemented (#280), M1's pending invitee (listing and joining in the accept batch) too (#281), the departing member's rewrite too (#284), a locked reset's too (#288).

## Invariants
- **M1** Only members read, update and delete a month; a month that does not exist yet can be read (inside a transaction) only by a member of its account. A user with a pending invitation to the account (`budget_invitations/{accountId}_{me}` exists) may also read its months (the query must filter `accountId == X`) and change only their `memberIds` (joining, M2 holds it to the account's after the write; the rule does not check the invitation itself: M2 requires the caller in the account's `memberIds` after the write, which only A6 lets a non-member reach): the accept batch needs the ids, and the invitee already holds the account key through the invitation.
- **M2** On create and update, `memberIds` equals the account's `memberIds` after the write (`getAfter(budget_accounts/{accountId})`, same order) and contains the caller: any member of a shared account writes the month for every member. On update the caller may instead be a member before the write, of the month and of the account (`get`, the account before the batch): a leaving Co-owner rewrites the account's months without themselves in the leave batch (#284; A7 is what lets them out of the account), while a former member left on a stale copy cannot. A locked reset (#288) takes the same path rewriting only `memberIds` (the payload untouched: the user has no account key; the next member to unlock strips their entries, A8).
- **M3** The id is `{accountId}_{month}`: `accountId` and `month` (`YYYY-MM`) match it, so they never change. Account ids are Firestore auto-ids (no `_`), so the first `_` splits the id (used when reading a month that does not exist yet).
- **M4** The doc is a fixed envelope: exactly the schema fields, with the documented types and sizes. `payload` stays below `MAX_MONTH_PAYLOAD_BYTES` (900,000 bytes), which the client checks before writing (size guard, `errors.budget.monthTooLarge`). Content (amounts, categories) is checked on the client.

## Schema
| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `accountId` | string | ✓ | the account the month belongs to; prefix of the doc id (M3) |
| `memberIds` | string[] | ✓ | `==` the account's `memberIds` (M2) |
| `month` | string (`YYYY-MM`) | ✓ | suffix of the doc id (M3) |
| `payload` | Bytes (≤ 900,000) | ✓ | `BudgetMonthPayload` (transactions), account key, 12-byte IV ‖ AES-GCM |

**TS type:** `packages/planning/src/api/budget/types.ts#BudgetMonthDoc`

## Write flows
| Flow | Endpoint | Writes | Atomic |
| --- | --- | --- | --- |
| Add a transaction (manual) | `packages/planning/src/api/budget/endpoints.ts#addBudgetTransaction` | get + set `budget_months/{accountId}_{month}` (created on the month's first transaction); with a confirmed category also sets `budget_rules/{me}` (see `budget_rules.md`) | ✅ transaction |
| Import a statement | `packages/planning/src/api/budget/endpoints.ts#importBudgetTransactions` | get every affected `budget_months/{accountId}_{month}`, then set each (created on its first transaction); the whole import fails when any month exceeds the size guard (`errors.budget.importTooLarge`); rows changed in the preview also set `budget_rules/{me}` | ✅ transaction |
| Delete transactions (one or bulk) | `packages/planning/src/api/budget/endpoints.ts#deleteBudgetTransactions` (`deleteBudgetTransaction` for one) | get + set every affected month, or delete a month once its last transaction is gone; the months of linked refunds / purchases (any account and month) are read and set too, to clean up the other side | ✅ transaction |
| Edit transactions (inline, dialog, bulk set category / confirm); move to another month / account | `packages/planning/src/api/budget/endpoints.ts#updateBudgetTransactions` | get every source and target month, then set each (a month left empty is deleted; a target month is created on its first transaction); a set / changed category also sets `budget_rules/{me}` | ✅ transaction |
| Split-offs: add, edit / exclude, remove | `packages/planning/src/api/budget/endpoints.ts#addBudgetSplitOff`, `#updateBudgetSplitOff`, `#removeBudgetSplitOff` | get + set the transaction's month; removing a refund split-off also gets + sets the refund's month | ✅ transaction |
| Link / unlink a refund | `packages/planning/src/api/budget/endpoints.ts#linkBudgetRefund`, `#unlinkBudgetRefund` | get the purchase's and the refund's months (any accounts and months), then set both | ✅ transaction |
| Accept an invitation (invitee) | `packages/planning/src/api/budget/endpoints.ts#acceptBudgetInvitation` | update `memberIds` (`arrayUnion(me)`) of every month of the account, with the account (see `budget_accounts.md`) | ✅ batch |
| Leave (Co-owner) / remove a member (owner) | `packages/planning/src/api/budget/endpoints.ts#leaveBudgetAccount` / `#removeBudgetAccountMember` | update `memberIds` (without the uid) and `payload` (re-encrypted without the uid's per-member entries) of every month of the account, with the account (see `budget_accounts.md`) | ✅ batch |
| Delete a category (Settings → Categories) | `packages/planning/src/api/budget/endpoints.ts#deleteBudgetCategory` | per account: get every month of the account (ids from the member query), then set the months whose transactions or split-offs use the category, with `budget_recurring/{accountId}` when a recurring transaction does | ✅ one transaction per account |
| Reset budget | `packages/planning/src/api/budget/endpoints.ts#resetBudget` | unlocked: first the leave of every shared account (its docs rewritten without the user, kept for the others); locked, the leave rewrites only `memberIds` (payload untouched; the next member to unlock strips the user's entries, see `budget_accounts.md`); then delete every `budget_months` doc where `memberIds array-contains me`, with every other budget document of the user; `budget_keys/{me}` in the last batch (see `budget_accounts.md`) | ⚠️ batches of 500 (keys last, so a failed reset stays locked and can be retried) |
| Delete an account (cascade) | `packages/planning/src/api/budget/endpoints.ts#deleteBudgetAccount` | first get + set the other accounts' months holding the other side of a refund link (unlinked, one transaction), then delete every `budget_months` doc where `memberIds array-contains me` and `accountId == id`, before the account itself (see `budget_accounts.md`) | ⚠️ unlink in one transaction, then batches of 500 |

## Queries
| Query | Endpoint | Allowed by |
| --- | --- | --- |
| `budget_months` where `memberIds array-contains me` and `month` between two months | `getBudgetTransactions` | read: member; index `memberIds CONTAINS, month ASC` |
| `budget_months` where `memberIds array-contains me` | `resetBudget`, `countBudgetCategoryTransactions`, `deleteBudgetCategory` | read: member |
| `budget_months` where `memberIds array-contains me`, `limit 1` | `setBudgetMainCurrency` (main currency locked once any transaction exists) | read: member |
| `budget_months` where `memberIds array-contains me` and `accountId == id` (optionally `limit 1`) | `getBudgetAccountsWithTransactions`, `countBudgetAccountTransactions`, `updateBudgetAccount`, `deleteBudgetAccount` | read: member; index `memberIds CONTAINS, accountId ASC` |
| `budget_months` where `accountId == id` | `acceptBudgetInvitation` | read: a pending invitee of the account (M1) |
| `get budget_months/{accountId}_{month}` (missing doc, inside a transaction) | `addBudgetTransaction`, `importBudgetTransactions`, `updateBudgetTransactions` (move target), refund link cleanup (a deleted other side) | read: member of `budget_accounts/{accountId}` |
| `get budget_months/{accountId}_{month}` for each month of a range (missing docs included) | `getAccountTransactions` (import preview duplicate check) | read: member of `budget_accounts/{accountId}` |

## Access matrix
| Actor \ operation | read / query `memberIds array-contains me` | read missing month | create (`memberIds ==` the account's, caller a member, valid) | create on another user's account | update (valid) | write invalid envelope / id mismatch / oversized | delete |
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
// BUDŻET: MIESIĄCE TRANSAKCJI (BUDGET_MONTHS)
// ==========================================
match /budget_months/{monthId} {
  function isBudgetAccountMember(accountId) {
    return request.auth.uid in get(/databases/$(database)/documents/budget_accounts/$(accountId)).data.memberIds;
  }

  // M2 + M3 + M4: the account's members, id == accountId_month, fixed envelope
  function isValidBudgetMonth() {
    let data = request.resource.data;
    return data.keys().hasOnly(['accountId', 'memberIds', 'month', 'payload']) &&
    data.keys().hasAll(['accountId', 'memberIds', 'month', 'payload']) &&
    data.accountId is string && data.month is string &&
    data.month.matches('^[0-9]{4}-(0[1-9]|1[0-2])$') &&
    monthId == data.accountId + '_' + data.month &&
    data.payload is bytes && data.payload.size() <= 900000 &&
    data.memberIds == getAfter(/databases/$(database)/documents/budget_accounts/$(data.accountId)).data.memberIds;
  }

  // A pending invitee of the document's account (they list its documents to join them in the accept batch)
  function isBudgetMonthInvitee() {
    return exists(/databases/$(database)/documents/budget_invitations/$(resource.data.accountId + '_' + request.auth.uid));
  }

  // M1: an existing month by its members or a pending invitee of its account; a missing one (first transaction of the
  // month) by the account's members
  allow read: if isAuthenticated() && (
    (resource == null && isBudgetAccountMember(monthId.split('_')[0])) ||
    (resource != null && (request.auth.uid in resource.data.memberIds || isBudgetMonthInvitee()))
  );
  allow create: if isAuthenticated() && isValidBudgetMonth() && request.auth.uid in request.resource.data.memberIds;
  // M1 + M2: by its members (a leaving one rewrites it without themselves); a joining invitee changes only `memberIds`
  // (M2 holds them to the account's after the write)
  allow update: if isAuthenticated() && isValidBudgetMonth() && (
    // A member who stays, or one leaving in this batch (a member of the account before it: a former member left
    // on a stale copy is not)
    (request.auth.uid in resource.data.memberIds &&
      (request.auth.uid in request.resource.data.memberIds || isBudgetAccountMember(request.resource.data.accountId))) ||
    (request.auth.uid in request.resource.data.memberIds &&
      request.resource.data.diff(resource.data).affectedKeys().hasOnly(['memberIds']))
  );
  allow delete: if isAuthenticated() && request.auth.uid in resource.data.memberIds;
}
```

## Tests
- Document access limit: 20 `get()` / `getAfter()` / `exists()` per batch or transaction; every month rule reads the same account doc, and the emulator counts repeated reads of one doc once (499 months + the account pass, #274), so the accept and leave / remove batches (which also rewrite `budget_recurring`) are tested with a many-month account on DEV before merge.
- `firestore-tests/budget/budget_months.spec.ts` — create / read / update / delete by the member, member-only query (reset), month-range query by `memberIds` + `month`, one account's months by `memberIds` + `accountId`, reading a missing month of an own vs a foreign account, other or extra members denied, both members of a shared account write its month with the account's `memberIds` (any other copy denied), a month on another user's account denied, id / `accountId` / `month` mismatch denied, invalid envelope (readable field, wrong types, oversized payload) denied, non-members / anonymous denied; a pending invitee lists the account's months by `accountId` (not another account's, not a stranger) and joins them in the accept batch, changing only `memberIds`; a leaving Co-owner rewrites them (`memberIds` and `payload`) without themselves in the leave batch, the owner rewrites them without a removed member; a member leaving in a locked reset rewrites only `memberIds`, the payload untouched; a member cannot drop themselves while staying on the account, and an outsider or a former member left on a stale copy cannot rewrite them.
- `packages/planning/src/api/budget/endpoints.emu.spec.ts` — transactions round-trip encrypted (no readable payee or amount), month packing, month-range query, the size guard rejects an oversized write, an import writes several months at once and fails as a whole over the size guard, one account's months read document by document, edits in place, moves across months and accounts in one transaction, frozen import fields, bulk edit / delete, a missing transaction fails the whole write, another user denied; a category delete moves (or uncategorizes and unconfirms) transactions and split-offs across accounts and months; Reset budget deletes the user's months and keeps other users'; deleting an account deletes only its months; on a seeded two-member account each member reads and writes only their own category / confirmed / excluded (transactions, split-offs, recurring), a missing entry gets the viewer's rule guess, a linked refund is excluded for everyone and cannot link across a shared account, and a private account stores its member's entry the same way.
