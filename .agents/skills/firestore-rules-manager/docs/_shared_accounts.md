# Planned: shared budget accounts (#149, ADR 0003)

Invariants for shared budget accounts, decided on the wayfinder map #149 and not implemented yet. This file holds no rules and is not compiled (the compiler and the schema guard skip `_*.md` files). The implementation (`/to-spec` → `/to-tickets`) moves each section into its collection file (invariants, schema, write flows, queries, access matrix, rules, tests) and deletes this file in its last ticket.

Terms (GLOSSARY.md): **Shared account**, **Account member**, **Account owner**, **Co-owner**, **Account invitation**, **Safety code**, **Key change warning**. Background: ADR `docs/adr/0003-shared-budget-accounts.md`.

**Global facts the invariants rely on**
- At most 6 Account members per account (`memberIds.size() <= 6`). Pending invitations count toward the limit, but the rules cannot count them: the client checks the sum, the rules only the members.
- `memberIds` keeps join order: the owner who created the account first, everyone else appended on accept. "The earliest Co-owner" is the first entry of `memberIds` after the departing owner is removed.
- Membership is decided on `budget_accounts/{id}`; month and recurring documents mirror its `memberIds` after every write (`getAfter`), so a batch that changes membership must rewrite them all.
- Friendship: `exists(/databases/$(database)/documents/users/$(a)/friendships/$(b))` (`users.md`).

## budget_accounts

Implemented in `budget_accounts.md`: schema (`ownerId`, `departedMemberIds`, no `hidden`), A1–A3 and A9 (#277), A6 (#281), A4 and a Co-owner's leave (#284), A5 (#285), the owner's leave with a handover (#287), `departedMemberIds` in a locked reset (A7) and A8 (#288). Invitees never read an account (A1): the invitation carries what the invitee needs.

- **A5 (#285, decided):** a pending invitation stays valid after a handover; its payload names the members as they were when invited and accept / reject keep notifying the inviter (the invitee cannot read the account's current owner). The inviter is still a member after handing over, so they hear the outcome and can tell the new owner; nothing more is needed.
- **Legacy-shaped items (#281):** accepting does not convert the account's months and recurring documents to the per-member shape; an item without `members` belongs to `memberIds[0]` (`memberEntries`). Unlocked flows that change `memberIds[0]` or strip a uid's entries rewrite those items into the `members` shape first (`withoutMemberMonth` / `withoutMemberRecurring`, #284); a locked reset cannot (known gap in `budget_accounts.md`, #288).

## budget_months and budget_recurring (M1, M2 / R1, R2)

Implemented in `budget_months.md` / `budget_recurring.md` (#280, #281, #284, #288). Document access limit: 20 `get()` / `getAfter()` / `exists()` per batch or transaction; every month rule reads the same account doc, and the emulator counts repeated reads of one doc once (499 months + the account pass, #274). The accept batch (#281) and the leave / remove batch (#284) are tested with a many-month account on DEV before merge.

## budget_invitations (I1–I5)

Implemented in `budget_invitations.md` (#279).

## budget_public_keys and budget_keys (K3)

Implemented in `budget_public_keys.md` (PK1–PK3) and `budget_keys.md` (`wrappedPrivateKey`, K3) (#278).

## budget_profiles (no rules change)

The pins (`uid → public key fingerprint`, #279) and the hidden account ids (#277) are in the encrypted `payload`. `mainAccountId` may point at a shared account; when the user loses it, the client asks for a new main account at the next unlock (the rules do not check it).

## users/{uid}/notifications (N2)

`budgetAccountId`, the `budget_invitation` type and its resolver (N4: sender or the account's current owner) are implemented in `users.md` (#279).

- **N2** Every outcome type is in force (`budget_invitation_accepted` / `budget_invitation_rejected`, #281, `budget_member_left` / `budget_member_removed`, #284, `budget_ownership_transferred`, #285, `budget_account_deleted`, #286). Reset deletes a user's pending invitations without notifying anyone (#287).

## Queries (new)

| Query | Allowed by |
| --- | --- |
| `get budget_public_keys/{friend}` (invite) | PK1: friend (`budget_public_keys.md`) |
