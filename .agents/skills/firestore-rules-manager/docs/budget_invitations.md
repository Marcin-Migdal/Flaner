# budget_invitations/{accountId}_{inviteeUid}

Account invitations (MFE `planning`, Budget; ADR 0003 §4): the Account owner offers a friend membership of one budget account. The invitation carries the account key wrapped to the invitee's public key (ephemeral-static ECDH P-256 + HKDF-SHA256 + AES-GCM, associated data: account path + invitee uid) and a payload encrypted with the account key (account name, the members' main currency), so the invitee never reads the account itself before accepting. One pending invitation per friend and account (deterministic id); invitations never expire. Only the budget API module `packages/planning/src/api/budget` reads and writes it.

Pending invitations count toward the limit of 6 Account members, but the rules cannot count them: the client checks members + pending, the rules only the members.

## Invariants
- **I1** Only the account's current owner creates an invitation, in their own name (`inviterId == me == get(account).ownerId`), for a friend (`users/{me}/friendships/{invitee}` exists) who has a public key (`budget_public_keys/{invitee}` exists), is not a member, and while the account has fewer than 6 members. The id is `{accountId}_{inviteeId}`; a create never overwrites (one pending invitation per friend and account).
- **I2** The invitee reads their own invitations (query `inviteeId == me`); members of the account read the account's invitations (query `accountId == X`). Nobody else reads them.
- **I3** Invitations are never updated.
- **I4** The invitee deletes their own (accept, reject, their reset); the account's current owner deletes any of the account's (cancel, delete the account, their reset, after a handover too). A pending invitation survives an ownership transfer.
- **I5** The fixed envelope: exactly the schema fields with the documented types and sizes; `accountId` and `inviteeId` match the id.

## Schema
| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `accountId` | string | ✓ | == the id's first part |
| `inviterId` | string | ✓ | the owner who invited (== caller on create) |
| `inviteeId` | string | ✓ | == the id's second part |
| `wrappedAccountKey` | Bytes (≤ 128) | ✓ | account key under the ECDH-derived AES-GCM key: 12-byte IV ‖ ciphertext |
| `ephemeralPublicKey` | Bytes (65) | ✓ | raw P-256 one-time public key of the inviter |
| `payload` | Bytes (≤ 4 KiB) | ✓ | `BudgetInvitationPayload` (account name and default currency, the members' main currency, the member ids when invited), account key |
| `createdAt` | number (ms) | ✓ | |

**TS type:** `packages/planning/src/api/budget/types.ts#BudgetInvitationDoc`

## Write flows
| Flow | Endpoint | Writes | Atomic |
| --- | --- | --- | --- |
| Invite a friend (owner, unlocked) | `packages/planning/src/api/budget/endpoints.ts#inviteToBudgetAccount` | create `budget_invitations/{accountId}_{invitee}` + set `users/{invitee}/notifications/budget_invitation_{accountId}` + (first share with that friend) update `budget_profiles/{me}` `payload` (key pin), `updatedAt` | ✅ batch |
| Cancel an invitation (owner) | `packages/planning/src/api/budget/endpoints.ts#cancelBudgetInvitation` | delete the invitation + the invitee's notification while unread (N4); nothing when the invitee already answered (queried first) | ✅ batch |
| Accept (invitee, unlocked) | `packages/planning/src/api/budget/endpoints.ts#acceptBudgetInvitation` | unwrap the account key with the private key; blocked when the payload's `mainCurrency` differs from the invitee's; join the account and its month / recurring documents (see `budget_accounts.md`, A6) + delete the invitation + the invitee's unread `budget_invitation` notification + create `budget_invitation_accepted` in the inviter's inbox | ✅ batch |
| Reject (invitee) | `packages/planning/src/api/budget/endpoints.ts#rejectBudgetInvitation` | delete the invitation + the invitee's unread notification + create `budget_invitation_rejected` in the inviter's inbox | ✅ batch |
| Delete an account | `packages/planning/src/api/budget/endpoints.ts#deleteBudgetAccount` | delete the account's pending invitations + each invitee's notification while unread (N4) in the last batch, with the account (see `budget_accounts.md`); the resolver's `get()` still sees the account deleted in the same batch | ⚠️ batches of 500, account last |
| Reset budget (locked or not) | `packages/planning/src/api/budget/endpoints.ts#resetBudget` | first, before any account changes: delete the user's received invitations (invitee) and every pending invitation of the accounts they own (owner), each with the invitee's unread `budget_invitation` notification; nobody is notified | ⚠️ batches of 500 |

## Queries
| Query | Endpoint | Allowed by |
| --- | --- | --- |
| `budget_invitations` where `inviteeId == me` | `getBudgetInvitations` (Budget banner), `getReceivedBudgetInvitations` / `subscribeToReceivedBudgetInvitations` ("Waiting for you" on Start), `resetBudget` | read: invitee (I2) |
| `get budget_invitations/{accountId}_{me}` | `acceptBudgetInvitation`, `rejectBudgetInvitation` | read: invitee (I2) |
| `budget_invitations` where `accountId == X` (`cancelBudgetInvitation`: `and inviteeId == Y`) | `getBudgetAccountMembers`, `getBudgetInviteCandidates`, `inviteToBudgetAccount`, `cancelBudgetInvitation`, `deleteBudgetAccount`, `resetBudget` | read: member of X (I2) |

## Access matrix
| Actor \ operation | read / query own (`inviteeId == me`) | read / query `accountId == X` | create (valid, for a friend with a key) | create for a non-friend / no key / member / at 6 members / overwrite | update | delete |
| --- | --- | --- | --- | --- | --- | --- |
| unauthenticated | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| stranger | – | ❌ | ❌ | ❌ | ❌ | ❌ |
| invitee | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| member, not owner | – | ✅ | ❌ | ❌ | ❌ | ❌ |
| owner | – | ✅ | ✅ | ❌ | ❌ | ✅ |

## Known gaps
None.

**Accepted risks**
- **R1** The rules cannot count pending invitations: the client keeps members + pending ≤ 6; a forged client can exceed it only with invitations the members see and the owner can cancel. Accepting still respects `memberIds.size() <= 6` (A3).
- **R2** The rules cannot check the encrypted content (the wrapped key, the payload); a malformed invitation fails on the invitee's side when they accept (ADR 0003: inviters are not authenticated, the Safety code exposes a planted invitation).

## Rules
```rules
// ==========================================
// BUDŻET: ZAPROSZENIA DO KONT (BUDGET_INVITATIONS)
// ==========================================
match /budget_invitations/{invitationId} {
  function budgetInvitationAccount(accountId) {
    return get(/databases/$(database)/documents/budget_accounts/$(accountId)).data;
  }

  // I5
  function isValidBudgetInvitation() {
    let data = request.resource.data;
    return data.keys().hasOnly([
      'accountId', 'inviterId', 'inviteeId', 'wrappedAccountKey', 'ephemeralPublicKey', 'payload', 'createdAt'
    ]) &&
    data.keys().hasAll([
      'accountId', 'inviterId', 'inviteeId', 'wrappedAccountKey', 'ephemeralPublicKey', 'payload', 'createdAt'
    ]) &&
    data.accountId is string && data.inviteeId is string && data.inviterId is string &&
    invitationId == data.accountId + '_' + data.inviteeId &&
    data.wrappedAccountKey is bytes && data.wrappedAccountKey.size() <= 128 &&
    data.ephemeralPublicKey is bytes && data.ephemeralPublicKey.size() == 65 &&
    data.payload is bytes && data.payload.size() <= 4096 &&
    data.createdAt is number;
  }

  // I1: the owner invites a friend with a public key who is not a member, below 6 members
  function canInviteToBudgetAccount() {
    let data = request.resource.data;
    let me = request.auth.uid;
    let account = budgetInvitationAccount(data.accountId);
    return data.inviterId == me && account.ownerId == me &&
      !(data.inviteeId in account.memberIds) && account.memberIds.size() < 6 &&
      exists(/databases/$(database)/documents/users/$(me)/friendships/$(data.inviteeId)) &&
      exists(/databases/$(database)/documents/budget_public_keys/$(data.inviteeId));
  }

  // I2
  allow read: if isAuthenticated() && (
    resource.data.inviteeId == request.auth.uid ||
    request.auth.uid in budgetInvitationAccount(resource.data.accountId).memberIds
  );
  // I1, I5; a create of an existing doc is an update (I3), so it never overwrites
  allow create: if isAuthenticated() && isValidBudgetInvitation() && canInviteToBudgetAccount();
  // I4
  allow delete: if isAuthenticated() && (
    resource.data.inviteeId == request.auth.uid ||
    budgetInvitationAccount(resource.data.accountId).ownerId == request.auth.uid
  );
}
```

## Tests
- `firestore-tests/budget/budget_invitations.spec.ts` — I1: owner invites a friend with a key; non-owner member, non-friend, friend without a key, existing member, a 6-member account, another `inviterId`, overwrite denied; I2: invitee reads own / queries `inviteeId == me`, members query `accountId == X`, stranger denied; I3: update denied; I4: invitee and owner delete, member (not owner) and stranger denied; I5: invalid envelope (extra / missing field, mismatched id, sizes) denied.
- `packages/planning/src/api/budget/endpoints.emu.spec.ts` (`npm run test:emulator`) — invite (pin, wrapped key unwraps with the friend's private key, notification without the account name), every blocked case (stranger, no key, member, already invited, members + pending at 6, key change), cancel (invitation and unread notification gone), delete an account deletes its invitations; the invitee lists their invitations (name, currencies, inviter, members), accept (whole history readable with their own rule guesses, unconfirmed; the owner keeps their categories; invitation and notification gone; the inviter notified), accept blocked on a main currency mismatch, a 120-month account accepted in one batch, reject (inviter notified, nothing shared); reset deletes the user's sent and received invitations and their notifications, notifying nobody.
