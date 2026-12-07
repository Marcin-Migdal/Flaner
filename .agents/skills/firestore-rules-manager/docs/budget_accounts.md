# budget_accounts/{accountId}

Budget accounts (MFE `planning`, Budget; ADRs 0002, 0003): a place the user's money sits. Readable: `memberIds`, `ownerId` (the Account owner), `departedMemberIds`, `defaultCurrency`, `createdAt` and `wrappedKeys` (the account's own data key wrapped by each member's user key). The name is encrypted in `payload` with the account key. Hiding an account is per member: the hidden account ids live in the user's encrypted `budget_profiles` payload, not here. Only the budget API module `packages/planning/src/api/budget` reads and writes it.

Shared accounts (#149, ADR 0003): A1–A3 and A9 are in force (#277), A6 (accept an invitation) too (#281), A4 and a Co-owner's leave (A7) too (#284), the handover (A5) too (#285), the owner's leave with a handover (A7, unlocked reset) too (#287), `departedMemberIds` in a locked reset (A7) and clearing departed members (A8) too (#288).

**Accounts written before #277** have a `hidden` field and no `ownerId`. The client migrates them at the first account read after unlock (`getBudgetAccounts` → `migrateLegacyAccounts`, one transaction): `ownerId` set to the single member, `hidden` removed and moved into the profile's hidden account ids. The rules accept that old shape only where the migration cannot run first: the migrating update itself, and delete (Reset budget works while locked). Creates and every other update need the new envelope.

## Invariants
- **A1** Only members read an account. Non-members never read it.
- **A2** Create: `memberIds == [me]`, `ownerId == me`, `wrappedKeys` holds exactly my key, no `departedMemberIds`.
- **A3** The doc is a fixed envelope: exactly the schema fields, with the documented types and sizes; `createdAt` never changes; `wrappedKeys.keys()` equal to `memberIds` as a set; `ownerId in memberIds`; `memberIds.size() <= 6`. Content (main account cannot be hidden or deleted, a hidden account cannot be main, the currency changes only while the account has no transactions, currency supported) is checked on the client.
- **A4** Owner manages: only the Account owner changes `payload` (the shared name) and `defaultCurrency`, and removes another member: `memberIds` loses exactly that one uid (the order of the rest kept) and `wrappedKeys` only its entry, nothing else changes in that write. The owner never removes themselves this way. An account without `ownerId` (before #277) is owned by its single member, who may add `ownerId == me` and drop `hidden` (the migration), alongside the owner's own edits.
- **A5** Hand ownership over: the Account owner sets `ownerId` to another current member and nothing else changes in that write; they become a Co-owner (who may leave, A7). A pending invitation stays valid and the new owner may cancel it (I4).
- **A7** Leave: a Co-owner (a member, not the owner) removes only themselves: `memberIds` loses their uid (the order of the rest kept), `wrappedKeys` only their entry, nothing else changes. The Account owner leaves the same way only in a write that also sets `ownerId` to the new `memberIds[0]` (the earliest-joined Co-owner): a Reset budget (#287); the client offers it nowhere else. A sole member cannot leave (A3: at least one member). Either leave may also add the caller (and only the caller) to `departedMemberIds`: a locked reset (#288), which cannot strip the caller's entries from the encrypted payloads.
- **A8** Clear departed members: any member removes uids from `departedMemberIds` (after stripping their per-member entries from every month and recurring payload of the account, which the rules cannot check), and nothing else changes in that write; the emptied list may be dropped (#288).
- **A6** Accept: a pending invitee (not a member) may append themselves at the end of `memberIds` and add only their own `wrappedKeys` entry, nothing else, only while `budget_invitations/{accountId}_{me}` exists before the write and not after it (`exists` and `!existsAfter`: the invitation is deleted in the same batch), and only if the result has at most 6 members (A3).
- **A9** Only the Account owner deletes the account (it is deleted for every member). An account without `ownerId` (before #277) is deleted by its member.

## Schema
| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `memberIds` | string[] (1–6) | ✓ | join order, the creator first; `== [me]` on create (A2) |
| `ownerId` | string | ✓ | the Account owner, `in memberIds` |
| `departedMemberIds` | string[] (≤ 6) | | members gone in a locked reset (A7), cleared by the next member to unlock (A8); absent on create |
| `defaultCurrency` | string (ISO 4217, 3) | ✓ | |
| `wrappedKeys` | map<uid, Bytes (≤ 128)> | ✓ | keys == `memberIds`; account key wrapped by the member's user key: 12-byte IV ‖ AES-GCM |
| `payload` | Bytes (≤ 4 KiB) | ✓ | `BudgetAccountPayload` (name), account key |
| `createdAt` | number (ms) | ✓ | immutable |

**TS type:** `packages/planning/src/api/budget/types.ts#BudgetAccountDoc`

## Write flows
| Flow | Endpoint | Writes | Atomic |
| --- | --- | --- | --- |
| Onboarding (main account) | `packages/planning/src/api/budget/endpoints.ts#createBudget` | set `budget_accounts/{new}` with keys, profile and categories (see `budget_keys.md`) | ✅ transaction |
| Reset budget | `packages/planning/src/api/budget/endpoints.ts#resetBudget` | first the user's pending invitations, sent and received (see `budget_invitations.md`); then, per shared account, the leave below (the owner's with `ownerId` = the new `memberIds[0]`, A7); locked, the leave rewrites only `memberIds` of the account's months and recurring document (payloads untouched) and adds the user to `departedMemberIds`; then delete every `budget_accounts` doc where `memberIds array-contains me` (the private ones left), with every other budget document of the user; `budget_keys/{me}` in the last batch | ⚠️ invitations in batches of 500, a batch per shared account, then batches of 500 (keys last, so a failed reset stays locked and can be retried) |
| Add an account | `packages/planning/src/api/budget/endpoints.ts#addBudgetAccount` | set `budget_accounts/{new}` | single write |
| Migrate accounts written before #277 (first account read after unlock) | `packages/planning/src/api/budget/endpoints.ts#getBudgetAccounts` → `migrateLegacyAccounts` | get `budget_profiles/{me}` and each old account + update each (`ownerId = me`, delete `hidden`) + update the profile `payload` (hidden account ids), `updatedAt` (only when one was hidden) | ✅ transaction |
| Rename / change currency / hide / show | `packages/planning/src/api/budget/endpoints.ts#updateBudgetAccount` | get `budget_profiles/{me}` and `budget_accounts/{id}` + update the account (`payload`, `defaultCurrency`; skipped when neither changes) + update the profile `payload` (hidden account ids), `updatedAt` (hide / show); the currency changes only while the account has no month (checked by a query just before) | ✅ transaction |
| Leave (Co-owner) / remove a member (owner) | `packages/planning/src/api/budget/endpoints.ts#leaveBudgetAccount` / `#removeBudgetAccountMember` | update the account (`memberIds` without the uid, `wrappedKeys.{uid}` deleted) + every month and recurring document of the account (`memberIds`, `payload` re-encrypted with the same account key without the uid's per-member entries) + a `budget_member_left` / `budget_member_removed` notification to every remaining member but the caller | ✅ batch |
| Hand ownership over (owner) | `packages/planning/src/api/budget/endpoints.ts#transferBudgetAccountOwnership` | update the account (`ownerId` = a Co-owner) + a `budget_ownership_transferred` notification to the new owner | ✅ batch |
| Accept an invitation (invitee) | `packages/planning/src/api/budget/endpoints.ts#acceptBudgetInvitation` | update the account (`memberIds` `arrayUnion(me)`, `wrappedKeys.{me}`: the account key re-wrapped with the user key) + every month and recurring document of the account (`memberIds`) + delete the invitation + the invitee's unread `budget_invitation` notification + notify the inviter (see `budget_invitations.md`) | ✅ batch |
| Clear departed members (first account read after unlock, a member sees `departedMemberIds`) | `packages/planning/src/api/budget/endpoints.ts#getBudgetAccounts` → `clearDepartedMembers` | update the account (`departedMemberIds` `arrayRemove` of the uids stripped, so one marked meanwhile stays; A8) + every month and recurring document of the account (`payload` re-encrypted with the same account key without the departed uids' per-member entries); a failure is reported and retried at the next read | ✅ batch |
| Make main | `packages/planning/src/api/budget/endpoints.ts#setMainBudgetAccount` | get `budget_accounts/{id}` and `budget_profiles/{me}` (account not hidden) + update `budget_profiles/{me}.mainAccountId` | ✅ transaction |
| Delete an account (owner; a shared one for every member) | `packages/planning/src/api/budget/endpoints.ts#deleteBudgetAccount` | delete every `budget_months` doc of the account, then delete `budget_accounts/{id}`, its `budget_recurring/{id}` (if it exists) and its pending `budget_invitations` (see `budget_invitations.md`) + a `budget_account_deleted` notification to every other member, with the profile's remembered file mappings and hidden account ids re-encrypted without it (if it was in them); never the main account | ⚠️ batches of 500, account last (a failed cascade leaves the account listed and can be retried) |

## Queries
| Query | Endpoint | Allowed by |
| --- | --- | --- |
| `budget_accounts` where `memberIds array-contains me` | `getBudgetAccounts`, `resetBudget`, `countSharedBudgetAccounts` (locked: how many shared accounts a reset leaves) | read: member |

## Access matrix
| Actor \ operation | read / query `memberIds array-contains me` | create (`memberIds == [me]`, `ownerId == me`, valid) | create with other / more members, another owner or `departedMemberIds` | update `payload` / `defaultCurrency` | remove one other member (and their key) | remove themselves (and their key) | hand over (`ownerId` to another member, alone) | any other change of members, owner or `departedMemberIds` | remove uids from `departedMemberIds` (alone) | migrate an account before #277 (`ownerId = me`, drop `hidden`) | write invalid envelope (incl. `hidden`) | delete |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| unauthenticated | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| non-member | ❌ | – | ❌ | ❌ | ❌ | – | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| member, not owner (Co-owner) | ✅ | – | – | ❌ | ❌ | ✅ (A7; may add only themselves to `departedMemberIds`) | ❌ | ❌ | ✅ (A8) | – | ❌ | ❌ |
| owner (or the member of an account before #277) | ✅ | ✅ | ❌ | ✅ | ✅ (A4) | ✅ only with `ownerId` = the new `memberIds[0]` (A7, reset; may add only themselves to `departedMemberIds`) | ✅ (A5) | ❌ | ✅ (A8) | ✅ | ❌ | ✅ |
| pending invitee | ❌ | – | ❌ | ❌ | ❌ | – | ❌ | ✅ only appending themselves with their own wrapped key, deleting the invitation (A6) | ❌ | ❌ | ❌ | ❌ |

## Known gaps
- **Locked reset by the account's creator (#288).** An item still in today's (private) shape belongs to `memberIds[0]` (`memberEntries`); a locked reset cannot rewrite it (no account key), so after the creator's locked reset such items read as the new first member's until they edit them, and the cleanup at the next unlock cannot tell them apart (it strips the per-member entries only). Closing it means converting those items to the per-member shape in the accept batch (#281).
- **Departed member who rejoins (#288).** Nothing keeps `departedMemberIds` apart from `memberIds`: a user who reset while locked and is invited again may accept before the marker is cleared. The cleanup then strips their entries too (their own first account read, right after the accept, does it before they categorize anything; another member's cleanup later could drop entries they made in between).
- **Marker limit (#288).** `departedMemberIds` holds at most 6 uids (A3): a seventh locked reset on one account before any member unlocks fails and can be retried after the next cleanup.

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
    // The caller's own key (a leaving Co-owner has none left)
    (!(me in data.wrappedKeys) || (data.wrappedKeys[me] is bytes && data.wrappedKeys[me].size() <= 128)) &&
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

  // `memberIds` loses exactly `uid` (the order of the rest kept), `wrappedKeys` only its entry; only `keys` change
  function dropsOnlyBudgetMember(uid, keys) {
    let before = resource.data;
    let after = request.resource.data;
    return uid in before.memberIds &&
      after.memberIds == before.memberIds.removeAll([uid]) &&
      after.diff(before).affectedKeys().hasOnly(keys) &&
      after.wrappedKeys.diff(before.wrappedKeys).affectedKeys().hasOnly([uid]);
  }

  // A7 (locked reset): `departedMemberIds` kept, or gaining only the caller
  function marksOnlySelfDeparted() {
    let was = resource.data.get('departedMemberIds', []).toSet();
    let now = request.resource.data.get('departedMemberIds', []).toSet();
    return now == was || now == was.union([request.auth.uid].toSet());
  }

  // A4: the owner removes one other member
  function isRemovingBudgetMember() {
    let removed = resource.data.memberIds.removeAll(request.resource.data.memberIds);
    return isBudgetAccountOwner() && removed.size() == 1 && !(request.auth.uid in removed) &&
      dropsOnlyBudgetMember(removed[0], ['memberIds', 'wrappedKeys']);
  }

  // A5: the owner makes another member the owner, nothing else changes
  function isHandingBudgetAccountOver() {
    let after = request.resource.data;
    return isBudgetAccountOwner() && after.ownerId != request.auth.uid && after.ownerId in resource.data.memberIds &&
      after.diff(resource.data).affectedKeys().hasOnly(['ownerId']);
  }

  // A7 (Co-owner part): a member who is not the owner removes themselves (marking themselves departed when locked)
  function isLeavingBudgetAccount() {
    return resource.data.get('ownerId', request.auth.uid) != request.auth.uid &&
      dropsOnlyBudgetMember(request.auth.uid, ['memberIds', 'wrappedKeys', 'departedMemberIds']) &&
      marksOnlySelfDeparted();
  }

  // A7 (owner part, reset): the owner removes themselves, handing the account to the earliest-joined Co-owner (and
  // marking themselves departed when locked)
  function isOwnerLeavingBudgetAccount() {
    let before = resource.data;
    let after = request.resource.data;
    let me = request.auth.uid;
    return before.get('ownerId', null) == me && me in before.memberIds &&
      after.memberIds == before.memberIds.removeAll([me]) &&
      after.ownerId == after.memberIds[0] &&
      after.diff(before).affectedKeys().hasOnly(['memberIds', 'wrappedKeys', 'ownerId', 'departedMemberIds']) &&
      after.wrappedKeys.diff(before.wrappedKeys).affectedKeys().hasOnly([me]) &&
      marksOnlySelfDeparted();
  }

  // A8: a member drops departed uids (after stripping their entries) or the whole marker, nothing else
  function isClearingDepartedBudgetMembers() {
    let before = resource.data;
    let after = request.resource.data;
    return request.auth.uid in before.memberIds &&
      after.diff(before).affectedKeys() == ['departedMemberIds'].toSet() &&
      before.get('departedMemberIds', []).toSet().hasAll(after.get('departedMemberIds', []));
  }

  // A1
  allow read: if isAuthenticated() && request.auth.uid in resource.data.memberIds;
  // A2
  allow create: if isAuthenticated() && isValidBudgetAccount() &&
    request.resource.data.memberIds == [request.auth.uid] &&
    request.resource.data.ownerId == request.auth.uid &&
    !('departedMemberIds' in request.resource.data);
  allow update: if isAuthenticated() && isValidBudgetAccount() && (
    // A4: the owner edits the name and the currency; the migration adds `ownerId` and drops `hidden`
    (isBudgetAccountOwner() && request.resource.data.ownerId == request.auth.uid &&
      request.resource.data.diff(resource.data).affectedKeys().hasOnly(['payload', 'defaultCurrency', 'ownerId', 'hidden'])) ||
    // A4: the owner removes another member
    isRemovingBudgetMember() ||
    // A5
    isHandingBudgetAccountOver() ||
    // A7: a Co-owner leaves, or the owner leaves handing over (reset)
    isLeavingBudgetAccount() ||
    isOwnerLeavingBudgetAccount() ||
    // A8
    isClearingDepartedBudgetMembers() ||
    // A6
    isAcceptingBudgetInvitation()
  );
  // A9
  allow delete: if isAuthenticated() && isBudgetAccountOwner();
}
```

## Tests
- `firestore-tests/budget/budget_accounts.spec.ts` — create with `ownerId == me`, member query / read, owner update / delete; other or extra members, another owner, `departedMemberIds` on create, foreign wrapped keys denied; changing members, owner or `departedMemberIds` denied; a co-member (not owner) reads but cannot update or delete; non-members / anonymous denied; invalid envelope (readable name, extra field, `hidden`, wrong types, missing `ownerId`) denied; an account before #277: migrating update and delete allowed, any other update denied; A6: the invitee appends themselves while deleting the invitation; no invitation, keeping it, any other change (payload, owner, order, another member's key, another member), a seventh member denied; A4: the owner removes one Co-owner (with their key); removing two, themselves, keeping the key, reordering or another change in the same write denied, a Co-owner cannot remove another; A7: a Co-owner removes themselves (with their key); keeping the key, taking another member or another change along, the owner leaving this way denied; the owner leaves handing the account to the earliest-joined Co-owner (who then renames it), a handover to a later one, without a handover or with another change denied; a leaving member marks only themselves departed (another uid, an extra one, or the owner removing a Co-owner with the marker denied), the owner's locked reset keeps the marker already there; A8: any member drops departed uids or the whole marker; adding a uid, another change along, or a non-member denied; the owner renames a shared account and changes its currency, a Co-owner cannot; A5: the owner makes a Co-owner the owner (roles swap: the former owner can no longer rename, may leave); a handover to a non-member, by a Co-owner or with another change denied.
- `packages/planning/src/api/budget/endpoints.emu.spec.ts` — main account created by onboarding holds no readable name; listed and decrypted by `getBudgetAccounts`; reset deletes only the user's accounts; another user denied. Account management: add (encrypted name, `ownerId == me`, no `hidden`), rename / hide / show (hidden ids in the profile, never on the account), currency locked once the account has transactions, make main, main account cannot be hidden or deleted, a hidden account cannot become main, delete cascades to the account's months only and drops it from the hidden ids; accounts before #277 migrated at the first read (owner backfilled, hidden moved) and deleted by a locked reset; another user denied. Leaving and removal (#284): a Co-owner leaves and reads nothing of the account afterwards, their entries stripped from every month and recurring document, the remaining members notified; the owner removes a Co-owner; the last Co-owner leaving makes the account ordinary; the owner cannot leave and a Co-owner cannot remove; a many-month account leaves in one batch; the departed member's stale hidden setting is cleared at the next account read. Managing a shared account (#285): the owner renames it and every member reads the new name, changes its currency while it has no month (locked once it has one); hands ownership to a Co-owner (roles swap, the new owner notified, cancels an invitation sent by the previous owner, the former owner may leave); a Co-owner cannot hand over, a non-member cannot receive it. Deleting a shared account (#286): the owner deletes its months, recurring document, pending invitations and the account, every other member is notified and no longer lists it; a Co-owner cannot delete it. Unlocked reset (#287): an owner's shared account passes to the earliest-joined Co-owner, a Co-owner's is left, both keep their months and recurring document without the user's entries, the remaining members notified; private accounts, sent and received invitations and the public key deleted. Locked reset (#288): the shared accounts a locked user would leave are counted; a Co-owner's locked reset drops them everywhere and marks them departed with the payloads untouched, and the next member to read their accounts strips the entries and clears the marker; an owner's passes to the earliest-joined Co-owner with the owner marked departed.
