# Planned: shared budget accounts (#149, ADR 0003)

Invariants for shared budget accounts, decided on the wayfinder map #149 and not implemented yet. This file holds no rules and is not compiled (the compiler and the schema guard skip `_*.md` files). The implementation (`/to-spec` → `/to-tickets`) moves each section into its collection file (invariants, schema, write flows, queries, access matrix, rules, tests) and deletes this file in its last ticket.

Terms (GLOSSARY.md): **Shared account**, **Account member**, **Account owner**, **Co-owner**, **Account invitation**, **Safety code**, **Key change warning**. Background: ADR `docs/adr/0003-shared-budget-accounts.md`.

**Global facts the invariants rely on**
- At most 6 Account members per account (`memberIds.size() <= 6`). Pending invitations count toward the limit, but the rules cannot count them: the client checks the sum, the rules only the members.
- `memberIds` keeps join order: the owner who created the account first, everyone else appended on accept. "The earliest Co-owner" is the first entry of `memberIds` after the departing owner is removed.
- Membership is decided on `budget_accounts/{id}`; month and recurring documents mirror its `memberIds` after every write (`getAfter`), so a batch that changes membership must rewrite them all.
- Friendship: `exists(/databases/$(database)/documents/users/$(a)/friendships/$(b))` (`users.md`).

## budget_accounts (replaces A1–A3)

**Schema changes:** add `ownerId` (string, required, a member of `memberIds`) and `departedMemberIds` (string[], optional, ≤ 6, uids no longer in `memberIds`). Remove `hidden` (per member, moves into the encrypted `budget_profiles` payload). `wrappedKeys` keys == `memberIds`.

- **A1** Only members read an account. Non-members, invitees included, never read it (the invitation carries what the invitee needs).
- **A2** Create: `memberIds == [me]`, `ownerId == me`, `wrappedKeys` holds exactly my key, no `departedMemberIds`.
- **A3** The doc is a fixed envelope: exactly the schema fields, documented types and sizes, `createdAt` immutable, `wrappedKeys.keys()` equal to `memberIds` as a set, `ownerId in memberIds`, `memberIds.size() <= 6`.
- **A4** Owner manages: the Account owner may change `payload` (the shared name) and `defaultCurrency` (client: only while the account has no month), and may remove another member (`memberIds` and `wrappedKeys` lose that uid only). The owner never removes themselves this way.
- **A5** Hand ownership over: the owner sets `ownerId` to another current member; nothing else changes.
- **A6** Accept: a non-member may append themselves to `memberIds` and add only their own `wrappedKeys` entry, nothing else, only while `budget_invitations/{accountId}_{me}` exists before the write and not after it (`exists` and `!existsAfter`), and only if the result has at most 6 members.
- **A7** Leave: a Co-owner may remove only themselves (`memberIds` and their `wrappedKeys` entry), optionally adding their uid to `departedMemberIds` in the same write (locked reset). An owner may leave only in a write that also sets `ownerId` to the new `memberIds[0]` (reset hands ownership to the earliest Co-owner; the client offers it only there).
- **A8** Any member may remove uids from `departedMemberIds` (after stripping their entries), and nothing else in that write; an empty list may be dropped.
- **A9** Only the owner deletes the account (it is deleted for every member).

**Rules sketch (A4–A8 as alternatives of `update`):**
```text
let before = resource.data; let after = request.resource.data; let me = request.auth.uid;
let changed = after.diff(before).affectedKeys();
// A4 owner edit / remove another: me == before.ownerId, changed ⊆ {payload, defaultCurrency, memberIds, wrappedKeys},
//    removed = before.memberIds.removeAll(after.memberIds) has size ≤ 1 and does not contain me, nothing added
// A5 transfer: me == before.ownerId, changed == {ownerId}, after.ownerId in before.memberIds, after.ownerId != me
// A6 accept: !(me in before.memberIds), after.memberIds == before.memberIds.concat([me]),
//    changed ⊆ {memberIds, wrappedKeys}, wrappedKeys gains only [me],
//    exists(budget_invitations/accountId_me) && !existsAfter(budget_invitations/accountId_me)
// A7 leave: me in before.memberIds, after.memberIds == before.memberIds.removeAll([me]), wrappedKeys loses only [me],
//    changed ⊆ {memberIds, wrappedKeys, departedMemberIds, ownerId}, departedMemberIds gains at most [me],
//    me == before.ownerId ? after.ownerId == after.memberIds[0] : !('ownerId' in changed)
// A8 clear marker: me in before.memberIds, changed == {departedMemberIds}, after list ⊆ before list
```

## budget_months and budget_recurring (replace M1, M2 / R1, R2)

No schema change (the per-member `members` map lives in the encrypted `payload`).

- **M1 / R1** Members (by the document's `memberIds`) read, update and delete. A document that does not exist yet is read (inside a transaction) by a member of its account. A member of the account, or a user with a pending invitation to it (`budget_invitations/{accountId}_{me}` exists), may also list the account's documents by `accountId == X`: the invitee needs the ids to rewrite `memberIds` in the accept batch, and already holds the account key through the invitation (rule pattern, verified on the emulator in #274: `request.auth.uid in resource.data.memberIds || request.auth.uid in get(/databases/$(database)/documents/budget_accounts/$(resource.data.accountId)).data.memberIds || exists(/databases/$(database)/documents/budget_invitations/$(resource.data.accountId + '_' + request.auth.uid))`; the query must filter `accountId == X`, an `in` list with a foreign account is denied).
- **M2 / R2** On create and update, `memberIds` equals the account's `memberIds` after the write (`getAfter(budget_accounts/{accountId}).data.memberIds`), and the caller is a member of the account after the write or was a member of the document before it (a departing member rewrites the account's documents without themselves in the leave batch). A locked reset rewrites `memberIds` and leaves `payload` untouched.
- Document access limit: 20 `get()` / `getAfter()` / `exists()` per batch or transaction. Every month rule reads the same account doc, and the emulator counts repeated reads of one doc once (499 months + the account pass, #274). Production is not verified: the first PR with the accept / leave / remove batch must test a many-month account on DEV (*Deploy Firestore* on the feature branch) before merge.
- Stripping a departed member's per-member entries from `payload` cannot be checked by the rules (encrypted); the client must do it in the same batch (or, after a locked reset, the next member to unlock).

## budget_invitations/{accountId}_{inviteeUid} (new collection)

**Schema:** `accountId` (string), `inviterId` (string), `inviteeId` (string), `wrappedAccountKey` (Bytes ≤ 128: account key under the ECDH-derived AES-GCM key, 12-byte IV ‖ ciphertext), `ephemeralPublicKey` (Bytes == 65, raw P-256), `payload` (Bytes ≤ 4 KiB: account name and the members' main currency, account key), `createdAt` (number). No updates.

- **I1** Only the account's current owner creates an invitation, in their own name (`inviterId == me == get(account).ownerId`), for a friend (`users/{me}/friendships/{invitee}` exists) who has a public key (`budget_public_keys/{invitee}` exists), is not a member, and while the account has fewer than 6 members. The id is `{accountId}_{inviteeId}`; a create never overwrites (one pending invitation per friend and account).
- **I2** The invitee reads their own invitations (query `inviteeId == me`); members of the account read the account's invitations (query `accountId == X`, same pattern as M1 / #274). Nobody else reads them.
- **I3** Invitations are never updated.
- **I4** The invitee deletes their own (accept, reject, their reset); the account's current owner deletes any of the account's (cancel, delete the account, their reset, after a handover too). A pending invitation survives an ownership transfer.
- **I5** The fixed envelope: exactly the schema fields with the documented types and sizes; `accountId` and `inviteeId` match the id.

## budget_public_keys/{uid} (new collection)

**Schema:** `publicKey` (Bytes == 65, raw P-256), `createdAt` (number).

- **PK1** The user and their friends read the key (`request.auth.uid == uid || exists(users/{uid}/friendships/{me})`).
- **PK2** Only the user creates it, once; no updates. Only the user deletes it (Reset budget). A new pair needs a reset.
- **PK3** Fixed envelope: exactly the schema fields with the documented types and sizes.

## budget_keys (changes K3, K4)

**Schema change:** add `wrappedPrivateKey` (Bytes ≤ 256, optional: `pkcs8` P-256 private key wrapped by the user key, 12-byte IV ‖ AES-GCM).

- **K3** After creation only re-wrapping is allowed: `keyId`, `createdAt` never change, and `wrappedPrivateKey` may be added once while missing (onboarding writes it on create; existing users at their first unlock after release) and is immutable after that.
- Onboarding and the first-unlock migration write `wrappedPrivateKey` and `budget_public_keys/{me}` in one transaction.

## budget_profiles (no rules change)

The encrypted `payload` gains the pins (`uid → public key fingerprint`) and the hidden account ids. `mainAccountId` may point at a shared account; when the user loses it, the client asks for a new main account at the next unlock (the rules do not check it).

## users/{uid}/notifications (changes N2, N4)

**Schema change:** add `budgetAccountId` (string, optional, the account id; never the account name).

- **N2** New types: `budget_invitation` (deterministic id `budget_invitation_{accountId}`), `budget_invitation_accepted`, `budget_invitation_rejected`, `budget_member_left`, `budget_member_removed`, `budget_ownership_transferred`, `budget_account_deleted`. No notification carries the account name (budget names are encrypted).
- **N4** The resolver of a `budget_invitation` notification is its sender or the current owner of `budget_accounts/{budgetAccountId}` (a new owner cancels an invitation sent by the previous one). Reset deletes a user's pending invitations without notifying anyone.

## Write flows (all new or changed)

| Flow | Writes | Atomic |
| --- | --- | --- |
| Onboarding / first unlock after release | `budget_keys/{me}.wrappedPrivateKey` + `budget_public_keys/{me}` | ✅ transaction |
| Invite a friend | create `budget_invitations/{accountId}_{invitee}` + notification `budget_invitation_{accountId}` | ✅ batch |
| Cancel an invitation (owner) | delete the invitation + the invitee's unread notification | ✅ batch |
| Accept | update account (A6) + every month and recurring doc of the account (`memberIds`) + delete the invitation + notify the owner | ✅ batch |
| Reject | delete the invitation + notify the owner | ✅ batch |
| Hand ownership over | update account `ownerId` + notify the new owner | ✅ batch |
| Leave (Co-owner) / remove (owner) | update account (A7 / A4) + every month and recurring doc (`memberIds`, `payload` stripped of the uid) + notify | ✅ batch |
| Delete a shared account (owner) | months, recurring, invitations, then the account + notify every member | ⚠️ batches of 500, account last (as today) |
| Reset budget, unlocked | per shared account: handover (owner) + leave as above; private accounts deleted as today; own invitations (sent and received) deleted; `budget_public_keys/{me}` with the keys in the last batch | ⚠️ batches of 500, keys last |
| Reset budget, locked | per shared account: account (A7 with `departedMemberIds`) + `memberIds` of its month and recurring docs (envelope only) | ⚠️ batches of 500, keys last |
| Clear a departed member (next member to unlock) | every month and recurring doc (`payload` stripped) + account `departedMemberIds` (A8) | ✅ batch |

## Queries (new)

| Query | Allowed by |
| --- | --- |
| `budget_invitations` where `inviteeId == me` | I2: invitee |
| `budget_invitations` where `accountId == X` | I2: member of X |
| `budget_months` / `budget_recurring` where `accountId == X` (accept) | M1 / R1: member of X, or a pending invitation to X |
| `get budget_public_keys/{friend}` | PK1: friend |
