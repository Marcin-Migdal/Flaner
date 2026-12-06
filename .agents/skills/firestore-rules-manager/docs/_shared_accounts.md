# Planned: shared budget accounts (#149, ADR 0003)

Invariants for shared budget accounts, decided on the wayfinder map #149 and not implemented yet. This file holds no rules and is not compiled (the compiler and the schema guard skip `_*.md` files). The implementation (`/to-spec` → `/to-tickets`) moves each section into its collection file (invariants, schema, write flows, queries, access matrix, rules, tests) and deletes this file in its last ticket.

Terms (GLOSSARY.md): **Shared account**, **Account member**, **Account owner**, **Co-owner**, **Account invitation**, **Safety code**, **Key change warning**. Background: ADR `docs/adr/0003-shared-budget-accounts.md`.

**Global facts the invariants rely on**
- At most 6 Account members per account (`memberIds.size() <= 6`). Pending invitations count toward the limit, but the rules cannot count them: the client checks the sum, the rules only the members.
- `memberIds` keeps join order: the owner who created the account first, everyone else appended on accept. "The earliest Co-owner" is the first entry of `memberIds` after the departing owner is removed.
- Membership is decided on `budget_accounts/{id}`; month and recurring documents mirror its `memberIds` after every write (`getAfter`), so a batch that changes membership must rewrite them all.
- Friendship: `exists(/databases/$(database)/documents/users/$(a)/friendships/$(b))` (`users.md`).

## budget_accounts (A4, A5, A7, A8)

Schema (`ownerId`, `departedMemberIds`, no `hidden`), A1–A3 and A9 are implemented in `budget_accounts.md` (#277), A6 (accept) too (#281); its update rule is a partial A4 (owner edits `payload` / `defaultCurrency`) that the alternatives below replace. Invitees never read an account (A1): the invitation carries what the invitee needs.

- **A4** Owner manages: the Account owner may change `payload` (the shared name) and `defaultCurrency` (client: only while the account has no month), and may remove another member (`memberIds` and `wrappedKeys` lose that uid only). The owner never removes themselves this way.
- **A5** Hand ownership over: the owner sets `ownerId` to another current member; nothing else changes. A pending invitation stays valid, but its payload names the members as they were when invited and the invitee cannot read the account: the invitation dialog marks the inviter as the owner, and accept / reject notify the inviter, not the new owner (#281). The handover ticket decides whether that needs fixing (e.g. notifying `ownerId` from a readable source).
- **A7** Leave: a Co-owner may remove only themselves (`memberIds` and their `wrappedKeys` entry), optionally adding their uid to `departedMemberIds` in the same write (locked reset). An owner may leave only in a write that also sets `ownerId` to the new `memberIds[0]` (reset hands ownership to the earliest Co-owner; the client offers it only there).
- **Legacy-shaped items (#281):** accepting does not convert the account's months and recurring documents to the per-member shape; an item without `members` belongs to `memberIds[0]` (`memberEntries`). Any flow that changes `memberIds[0]` (A7: the owner leaves or resets) or strips a uid's entries must first rewrite those items into the `members` shape (attributing them to the current `memberIds[0]`) in the same batch.
- **A8** Any member may remove uids from `departedMemberIds` (after stripping their entries), and nothing else in that write; an empty list may be dropped.

**Rules sketch (A4, A5, A7, A8 as alternatives of `update`, next to A6):**
```text
let before = resource.data; let after = request.resource.data; let me = request.auth.uid;
let changed = after.diff(before).affectedKeys();
// A4 owner edit / remove another: me == before.ownerId, changed ⊆ {payload, defaultCurrency, memberIds, wrappedKeys},
//    removed = before.memberIds.removeAll(after.memberIds) has size ≤ 1 and does not contain me, nothing added
// A5 transfer: me == before.ownerId, changed == {ownerId}, after.ownerId in before.memberIds, after.ownerId != me
// A7 leave: me in before.memberIds, after.memberIds == before.memberIds.removeAll([me]), wrappedKeys loses only [me],
//    changed ⊆ {memberIds, wrappedKeys, departedMemberIds, ownerId}, departedMemberIds gains at most [me],
//    me == before.ownerId ? after.ownerId == after.memberIds[0] : !('ownerId' in changed)
// A8 clear marker: me in before.memberIds, changed == {departedMemberIds}, after list ⊆ before list
```

## budget_months and budget_recurring (replace M1, M2 / R1, R2)

No schema change (the per-member `members` map lives in the encrypted `payload`, #280).

- **M1 / R1** Implemented in `budget_months.md` / `budget_recurring.md`, with the pending invitee's listing and join (#281).
- **M2 / R2** Implemented in `budget_months.md` / `budget_recurring.md` (#280): `memberIds` equals the account's `memberIds` after the write and contains the caller. Still planned: the caller may instead have been a member of the document before the write (a departing member rewrites the account's documents without themselves in the leave batch). A locked reset rewrites `memberIds` and leaves `payload` untouched.
- Document access limit: 20 `get()` / `getAfter()` / `exists()` per batch or transaction. Every month rule reads the same account doc, and the emulator counts repeated reads of one doc once (499 months + the account pass, #274). The accept batch (#281) is tested with a many-month account on DEV before merge; leave / remove reuse its pattern.
- Stripping a departed member's per-member entries from `payload` cannot be checked by the rules (encrypted); the client must do it in the same batch (or, after a locked reset, the next member to unlock).

## budget_invitations (I1–I5)

Implemented in `budget_invitations.md` (#279).

## budget_public_keys and budget_keys (K3)

Implemented in `budget_public_keys.md` (PK1–PK3) and `budget_keys.md` (`wrappedPrivateKey`, K3) (#278).

## budget_profiles (no rules change)

The pins (`uid → public key fingerprint`, #279) and the hidden account ids (#277) are in the encrypted `payload`. `mainAccountId` may point at a shared account; when the user loses it, the client asks for a new main account at the next unlock (the rules do not check it).

## users/{uid}/notifications (N2)

`budgetAccountId`, the `budget_invitation` type and its resolver (N4: sender or the account's current owner) are implemented in `users.md` (#279).

- **N2** Planned types (`budget_invitation_accepted` / `budget_invitation_rejected` are in force, #281): `budget_member_left`, `budget_member_removed`, `budget_ownership_transferred`, `budget_account_deleted` (random ids, outcome notifications). No notification carries the account name (budget names are encrypted). Reset deletes a user's pending invitations without notifying anyone.

## Write flows (all new or changed)

| Flow | Writes | Atomic |
| --- | --- | --- |
| Hand ownership over | update account `ownerId` + notify the new owner | ✅ batch |
| Leave (Co-owner) / remove (owner) | update account (A7 / A4) + every month and recurring doc (`memberIds`, `payload` stripped of the uid) + notify | ✅ batch |
| Delete a shared account (owner) | months, recurring, invitations, then the account + notify every member | ⚠️ batches of 500, account last (as today) |
| Reset budget, unlocked | per shared account: handover (owner) + leave as above; private accounts deleted as today; own invitations (sent and received) deleted; `budget_public_keys/{me}` with the keys in the last batch | ⚠️ batches of 500, keys last |
| Reset budget, locked | per shared account: account (A7 with `departedMemberIds`) + `memberIds` of its month and recurring docs (envelope only) | ⚠️ batches of 500, keys last |
| Clear a departed member (next member to unlock) | every month and recurring doc (`payload` stripped) + account `departedMemberIds` (A8) | ✅ batch |

## Queries (new)

| Query | Allowed by |
| --- | --- |
| `get budget_public_keys/{friend}` (invite) | PK1: friend (`budget_public_keys.md`) |
