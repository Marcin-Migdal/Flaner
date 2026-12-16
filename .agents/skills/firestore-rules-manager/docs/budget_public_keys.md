# budget_public_keys/{uid}

The public half of a Budget user's identity (MFE `planning`, Budget; ADR 0003 §2): a raw ECDH P-256 public key, so a friend can wrap an account key to the user in an Account invitation. One doc per user (doc id == uid). The private half is wrapped in `budget_keys/{uid}.wrappedPrivateKey`; both are written in one transaction. Only the budget API module `packages/planning/src/api/budget` reads and writes it.

## Invariants
- **PK1** The user and their friends read the key (`users/{uid}/friendships/{me}` exists), so strangers cannot enumerate Budget users. Nobody else reads it.
- **PK2** Only the user creates it, once; it is never updated. Only the user deletes it (Reset budget). A new key pair needs a reset.
- **PK3** The doc is a fixed envelope: exactly the schema fields, with the documented types and sizes. Whether the key is a valid P-256 point is checked on the client (Web Crypto rejects it on import).

## Schema
| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `publicKey` | Bytes (65) | ✓ | raw (uncompressed) P-256 public key |
| `createdAt` | number (ms) | ✓ | |

**TS type:** `packages/planning/src/api/budget/types.ts#BudgetPublicKeyDoc`

## Write flows
| Flow | Endpoint | Writes | Atomic |
| --- | --- | --- | --- |
| Onboarding | `packages/planning/src/api/budget/endpoints.ts#createBudget` | set `budget_public_keys/{me}` with the keys (incl. `wrappedPrivateKey`), profile, categories and main account (see `budget_keys.md`) | ✅ transaction |
| Key pair at the first unlock after #278 | `packages/planning/src/api/budget/endpoints.ts#openBudget` → `createKeyPair` | set `budget_public_keys/{me}` + update `budget_keys/{me}.wrappedPrivateKey` (see `budget_keys.md`) | ✅ transaction |
| Reset budget | `packages/planning/src/api/budget/endpoints.ts#resetBudget` | delete `budget_public_keys/{me}` with `budget_keys/{me}` in the last batch | ⚠️ batches of 500 (see `budget_keys.md`) |

## Queries
| Query | Endpoint | Allowed by |
| --- | --- | --- |
| `get budget_public_keys/{friend}` | `getBudgetInviteCandidates` (invite dialog), `inviteToBudgetAccount` | read: friend (PK1) |
| `get budget_public_keys/{me}` + `get budget_public_keys/{other}` | `getBudgetSafetyCode` (Safety code; an unreadable key, e.g. no longer friends, gives no code) | read: self / friend (PK1) |

## Access matrix
| Actor \ operation | read | create (valid, none yet) | update | write invalid envelope | delete |
| --- | --- | --- | --- | --- | --- |
| unauthenticated | ❌ | ❌ | ❌ | ❌ | ❌ |
| other user | ❌ | ❌ | ❌ | ❌ | ❌ |
| friend | ✅ | ❌ | ❌ | ❌ | ❌ |
| self | ✅ | ✅ | ❌ | ❌ | ✅ |

## Known gaps
- The rules do not check that the public key matches `budget_keys/{uid}.wrappedPrivateKey` (it is encrypted); the client writes both in one transaction.

## Rules
```rules
// ==========================================
// BUDŻET: KLUCZE PUBLICZNE (BUDGET_PUBLIC_KEYS)
// ==========================================
match /budget_public_keys/{uid} {
  function isValidBudgetPublicKey() {
    let data = request.resource.data;
    return data.keys().hasOnly(['publicKey', 'createdAt']) &&
    data.keys().hasAll(['publicKey', 'createdAt']) &&
    data.publicKey is bytes && data.publicKey.size() == 65 &&
    data.createdAt is number;
  }

  // PK1: self and friends
  allow read: if isAuthenticated() &&
    (request.auth.uid == uid || exists(/databases/$(database)/documents/users/$(uid)/friendships/$(request.auth.uid)));
  // PK2: created once (a create of an existing doc is an update), never updated
  allow create: if isAuthenticated() && request.auth.uid == uid && isValidBudgetPublicKey();
  allow delete: if isAuthenticated() && request.auth.uid == uid;
}
```

## Tests
- `firestore-tests/budget/budget_public_keys.spec.ts` — read by self and a friend (also of a missing doc), strangers / anonymous denied; create by self only; updates denied; invalid envelope (wrong size, not bytes, extra or missing field) denied; delete by self only.
- `packages/planning/src/api/budget/endpoints.emu.spec.ts` (`npm run test:emulator`) — onboarding and the first unlock write it through the API module, reset deletes it; both members get the same Safety code, and none without a readable key (no budget identity, a stranger).
