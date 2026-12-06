# budget_accounts/{accountId}

Budget accounts (MFE `planning`, Budget; ADRs 0002, 0003): a place the user's money sits. Readable: `memberIds`, `ownerId` (the Account owner), `departedMemberIds`, `defaultCurrency`, `createdAt` and `wrappedKeys` (the account's own data key wrapped by each member's user key). The name is encrypted in `payload` with the account key. Hiding an account is per member: the hidden account ids live in the user's encrypted `budget_profiles` payload, not here. Only the budget API module `packages/planning/src/api/budget` reads and writes it.

Shared accounts (#149, ADR 0003): A1–A3 and A9 are in force (#277), A6 (accept an invitation) too (#281). The other membership changes (A4, A5, A7, A8: owner edits and removals, handover, leave, clearing departed members) are still planned in `_shared_accounts.md`; until they land members join only by accepting, and only the owner edits the account.

**Accounts written before #277** have a `hidden` field and no `ownerId`. The client migrates them at the first account read after unlock (`getBudgetAccounts` → `migrateLegacyAccounts`, one transaction): `ownerId` set to the single member, `hidden` removed and moved into the profile's hidden account ids. The rules accept that old shape only where the migration cannot run first: the migrating update itself, and delete (Reset budget works while locked). Creates and every other update need the new envelope.

## Invariants
- **A1** Only members read an account. Non-members never read it.
- **A2** Create: `memberIds == [me]`, `ownerId == me`, `wrappedKeys` holds exactly my key, no `departedMemberIds`.
- **A3** The doc is a fixed envelope: exactly the schema fields, with the documented types and sizes; `createdAt` never changes; `wrappedKeys.keys()` equal to `memberIds` as a set; `ownerId in memberIds`; `memberIds.size() <= 6`. Content (main account cannot be hidden or deleted, a hidden account cannot be main, the currency changes only while the account has no transactions, currency supported) is checked on the client.
- **A4 (partial, until the shared-accounts flows land)** Only the Account owner updates the account, and only `payload` and `defaultCurrency`; `memberIds`, `wrappedKeys`, `ownerId` and `departedMemberIds` stay as they are. An account without `ownerId` (before #277) is owned by its single member, who may add `ownerId == me` and drop `hidden` (the migration), alongside the owner's own edits.
- **A6** Accept: a pending invitee (not a member) may append themselves at the end of `memberIds` and add only their own `wrappedKeys` entry, nothing else, only while `budget_invitations/{accountId}_{me}` exists before the write and not after it (`exists` and `!existsAfter`: the invitation is deleted in the same batch), and only if the result has at most 6 members (A3).
- **A9** Only the Account owner deletes the account (it is deleted for every member). An account without `ownerId` (before #277) is deleted by its member.

## Schema
| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `memberIds` | string[] (1–6) | ✓ | join order, the creator first; `== [me]` on create (A2) |
| `ownerId` | string | ✓ | the Account owner, `in memberIds` |
| `departedMemberIds` | string[] (≤ 6) | | members gone in a locked reset (A7, planned); absent on create |
| `defaultCurrency` | string (ISO 4217, 3) | ✓ | |
| `wrappedKeys` | map<uid, Bytes (≤ 128)> | ✓ | keys == `memberIds`; account key wrapped by the member's user key: 12-byte IV ‖ AES-GCM |
| `payload` | Bytes (≤ 4 KiB) | ✓ | `BudgetAccountPayload` (name), account key |
| `createdAt` | number (ms) | ✓ | immutable |

**TS type:** `packages/planning/src/api/budget/types.ts#BudgetAccountDoc`

## Write flows
| Flow | Endpoint | Writes | Atomic |
| --- | --- | --- | --- |
| Onboarding (main account) | `packages/planning/src/api/budget/endpoints.ts#createBudget` | set `budget_accounts/{new}` with keys, profile and categories (see `budget_keys.md`) | ✅ transaction |
| Reset budget | `packages/planning/src/api/budget/endpoints.ts#resetBudget` | delete every `budget_accounts` doc where `memberIds array-contains me`, with every other budget document of the user; `budget_keys/{me}` in the last batch | ⚠️ batches of 500 (keys last, so a failed reset stays locked and can be retried) |
| Add an account | `packages/planning/src/api/budget/endpoints.ts#addBudgetAccount` | set `budget_accounts/{new}` | single write |
| Migrate accounts written before #277 (first account read after unlock) | `packages/planning/src/api/budget/endpoints.ts#getBudgetAccounts` → `migrateLegacyAccounts` | get `budget_profiles/{me}` and each old account + update each (`ownerId = me`, delete `hidden`) + update the profile `payload` (hidden account ids), `updatedAt` (only when one was hidden) | ✅ transaction |
| Rename / change currency / hide / show | `packages/planning/src/api/budget/endpoints.ts#updateBudgetAccount` | get `budget_profiles/{me}` and `budget_accounts/{id}` + update the account (`payload`, `defaultCurrency`; skipped when neither changes) + update the profile `payload` (hidden account ids), `updatedAt` (hide / show); the currency changes only while the account has no month (checked by a query just before) | ✅ transaction |
| Accept an invitation (invitee) | `packages/planning/src/api/budget/endpoints.ts#acceptBudgetInvitation` | update the account (`memberIds` `arrayUnion(me)`, `wrappedKeys.{me}`: the account key re-wrapped with the user key) + every month and recurring document of the account (`memberIds`) + delete the invitation + the invitee's unread `budget_invitation` notification + notify the inviter (see `budget_invitations.md`) | ✅ batch |
| Make main | `packages/planning/src/api/budget/endpoints.ts#setMainBudgetAccount` | get `budget_accounts/{id}` and `budget_profiles/{me}` (account not hidden) + update `budget_profiles/{me}.mainAccountId` | ✅ transaction |
| Delete an account | `packages/planning/src/api/budget/endpoints.ts#deleteBudgetAccount` | delete every `budget_months` doc of the account, then delete `budget_accounts/{id}`, its `budget_recurring/{id}` (if it exists) and its pending `budget_invitations` (see `budget_invitations.md`) with the profile's remembered file mappings and hidden account ids re-encrypted without it (if it was in them); never the main account | ⚠️ batches of 500, account last (a failed cascade leaves the account listed and can be retried) |

## Queries
| Query | Endpoint | Allowed by |
| --- | --- | --- |
| `budget_accounts` where `memberIds array-contains me` | `getBudgetAccounts`, `resetBudget` | read: member |

## Access matrix
| Actor \ operation | read / query `memberIds array-contains me` | create (`memberIds == [me]`, `ownerId == me`, valid) | create with other / more members, another owner or `departedMemberIds` | update `payload` / `defaultCurrency` | update members, owner or `departedMemberIds` | migrate an account before #277 (`ownerId = me`, drop `hidden`) | write invalid envelope (incl. `hidden`) | delete |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| unauthenticated | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| non-member | ❌ | – | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| member, not owner | ✅ | – | – | ❌ | ❌ | – | ❌ | ❌ |
| owner (or the member of an account before #277) | ✅ | ✅ | ❌ | ✅ | ❌ | ✅ | ❌ | ✅ |
| pending invitee | ❌ | – | ❌ | ❌ | ✅ only appending themselves with their own wrapped key, deleting the invitation (A6) | ❌ | ❌ | ❌ |

## Known gaps
None.

## Rules
```rules
// ==========================================
// BUDŻET: KONTA (BUDGET_ACCOUNTS)
// ==========================================
match /budget_accounts/{accountId} {
  // A3: fixed envelope, a wrapped key per member, the owner one of the members
  function isValidBudgetAccount() {
    let data = request.resource.data;
    let me = request.auth.uid;
    return request.resource.data.keys().hasOnly([
      'memberIds', 'ownerId', 'departedMemberIds', 'defaultCurrency', 'wrappedKeys', 'payload', 'createdAt'
    ]) &&
    data.keys().hasAll(['memberIds', 'ownerId', 'defaultCurrency', 'wrappedKeys', 'payload', 'createdAt']) &&
    data.memberIds is list && data.memberIds.size() >= 1 && data.memberIds.size() <= 6 &&
    data.ownerId is string && data.ownerId in data.memberIds &&
    (!('departedMemberIds' in data) || (data.departedMemberIds is list && data.departedMemberIds.size() <= 6)) &&
    data.defaultCurrency is string && data.defaultCurrency.size() == 3 &&
    data.wrappedKeys is map &&
    data.wrappedKeys.keys().hasOnly(data.memberIds) && data.wrappedKeys.keys().hasAll(data.memberIds) &&
    data.wrappedKeys[me] is bytes && data.wrappedKeys[me].size() <= 128 &&
    data.payload is bytes && data.payload.size() <= 4096 &&
    data.createdAt is number;
  }

  // The Account owner; an account written before #277 has no `ownerId` and its single member owns it
  function isBudgetAccountOwner() {
    return request.auth.uid in resource.data.memberIds &&
      resource.data.get('ownerId', request.auth.uid) == request.auth.uid;
  }

  // A6: a pending invitee appends themselves (and only their wrapped key) while deleting their invitation
  function isAcceptingBudgetInvitation() {
    let before = resource.data;
    let after = request.resource.data;
    let me = request.auth.uid;
    return !(me in before.memberIds) &&
      after.memberIds == before.memberIds.concat([me]) &&
      after.diff(before).affectedKeys().hasOnly(['memberIds', 'wrappedKeys']) &&
      after.wrappedKeys.diff(before.wrappedKeys).affectedKeys().hasOnly([me]) &&
      exists(/databases/$(database)/documents/budget_invitations/$(accountId + '_' + me)) &&
      !existsAfter(/databases/$(database)/documents/budget_invitations/$(accountId + '_' + me));
  }

  // A1
  allow read: if isAuthenticated() && request.auth.uid in resource.data.memberIds;
  // A2
  allow create: if isAuthenticated() && isValidBudgetAccount() &&
    request.resource.data.memberIds == [request.auth.uid] &&
    request.resource.data.ownerId == request.auth.uid &&
    !('departedMemberIds' in request.resource.data);
  allow update: if isAuthenticated() && isValidBudgetAccount() && (
    // A4 (partial): the owner edits the name and the currency; the migration adds `ownerId` and drops `hidden`
    (isBudgetAccountOwner() && request.resource.data.ownerId == request.auth.uid &&
      request.resource.data.diff(resource.data).affectedKeys().hasOnly(['payload', 'defaultCurrency', 'ownerId', 'hidden'])) ||
    // A6
    isAcceptingBudgetInvitation()
  );
  // A9
  allow delete: if isAuthenticated() && isBudgetAccountOwner();
}
```

## Tests
- `firestore-tests/budget/budget_accounts.spec.ts` — create with `ownerId == me`, member query / read, owner update / delete; other or extra members, another owner, `departedMemberIds` on create, foreign wrapped keys denied; changing members, owner or `departedMemberIds` denied; a co-member (not owner) reads but cannot update or delete; non-members / anonymous denied; invalid envelope (readable name, extra field, `hidden`, wrong types, missing `ownerId`) denied; an account before #277: migrating update and delete allowed, any other update denied; A6: the invitee appends themselves while deleting the invitation; no invitation, keeping it, any other change (payload, owner, order, another member's key, another member), a seventh member denied.
- `packages/planning/src/api/budget/endpoints.emu.spec.ts` — main account created by onboarding holds no readable name; listed and decrypted by `getBudgetAccounts`; reset deletes only the user's accounts; another user denied. Account management: add (encrypted name, `ownerId == me`, no `hidden`), rename / hide / show (hidden ids in the profile, never on the account), currency locked once the account has transactions, make main, main account cannot be hidden or deleted, a hidden account cannot become main, delete cascades to the account's months only and drops it from the hidden ids; accounts before #277 migrated at the first read (owner backfilled, hidden moved) and deleted by a locked reset; another user denied.
