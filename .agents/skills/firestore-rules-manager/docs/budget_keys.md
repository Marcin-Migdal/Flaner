# budget_keys/{uid}

The Budget's key material (MFE `planning`, Budget; ADRs 0002, 0003). One doc per user (doc id == Firebase Auth uid). It holds the random **user key** wrapped twice — by a key derived from the budget passphrase (PBKDF2-SHA256, per-user `salt`, `iterations`) and by the recovery key — and never the passphrase or the recovery key themselves. It also holds the private key of the user's budget identity (ECDH P-256, ADR 0003 §2), wrapped by the user key; the matching public key lives in `budget_public_keys/{uid}`. Only the budget API module `packages/planning/src/api/budget` reads and writes it.

**Keys written before #278** have no `wrappedPrivateKey`. The client adds it, with `budget_public_keys/{me}`, in one transaction at the first unlock after release (`openBudget`); a failed attempt is retried at the next unlock.

## Invariants
- **K1** Only the user reads, writes and deletes their own keys.
- **K2** The keys are created only when the user has none: onboarding is a create, never an overwrite. A second onboarding (another device, a stale tab) must fail instead of replacing the user key, which would make all existing budget data unreadable.
- **K3** After creation only re-wrapping is allowed (change passphrase, new recovery key, #170): `keyId` and `createdAt` never change. A new user key (new `keyId`) needs a reset, which deletes the doc first. `wrappedPrivateKey` is written on create (onboarding) or added once while missing (first unlock after #278), and never changes or disappears after that: a new key pair needs a reset.
- **K4** The doc is a fixed envelope: exactly the schema fields, with the documented types and sizes. Whether the wrapped keys really unwrap is checked on the client.

## Schema
| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `salt` | Bytes (16) | ✓ | PBKDF2 salt |
| `iterations` | int | ✓ | PBKDF2-SHA256 rounds, ≥ 600,000 |
| `keyId` | string (≤ 64) | ✓ | random id of the user key; immutable (K3) |
| `passphraseWrappedKey` | Bytes (≤ 128) | ✓ | user key wrapped by the passphrase key: 12-byte IV ‖ AES-GCM |
| `recoveryWrappedKey` | Bytes (≤ 128) | ✓ | user key wrapped by the recovery key (HKDF-SHA256): 12-byte IV ‖ AES-GCM |
| `wrappedPrivateKey` | Bytes (≤ 256) | | `pkcs8` P-256 private key wrapped by the user key: 12-byte IV ‖ AES-GCM; missing only on keys written before #278 (K3) |
| `createdAt` | number (ms) | ✓ | immutable |
| `updatedAt` | number (ms) | ✓ | |

**TS type:** `packages/planning/src/api/budget/types.ts#BudgetKeysDoc`

## Write flows
| Flow | Endpoint | Writes | Atomic |
| --- | --- | --- | --- |
| Onboarding | `packages/planning/src/api/budget/endpoints.ts#createBudget` | read `budget_keys/{me}` (must be missing), set `budget_keys/{me}` (with `wrappedPrivateKey`) + `budget_public_keys/{me}` + `budget_profiles/{me}` + `budget_categories/{me}` + `budget_accounts/{new}` | ✅ transaction |
| Key pair at the first unlock after #278 (passphrase, recovery key or remembered device) | `packages/planning/src/api/budget/endpoints.ts#openBudget` → `createKeyPair` | read `budget_keys/{me}` (`keyId` must be unchanged; when `wrappedPrivateKey` is already there, nothing is written), update `wrappedPrivateKey`, `updatedAt` + set `budget_public_keys/{me}` | ✅ transaction (a failure is retried at the next unlock) |
| Change passphrase (also after a recovery-key unlock) | `packages/planning/src/api/budget/endpoints.ts#changeBudgetPassphrase` | read `budget_keys/{me}` (`keyId` must be unchanged), update `salt`, `iterations`, `passphraseWrappedKey`, `updatedAt` | ✅ transaction |
| New recovery key | `packages/planning/src/api/budget/endpoints.ts#replaceRecoveryKey` | read `budget_keys/{me}` (`keyId` must be unchanged), update `recoveryWrappedKey`, `updatedAt` | ✅ transaction |
| Reset budget | `packages/planning/src/api/budget/endpoints.ts#resetBudget` | delete `budget_keys/{me}`, with every other budget document of the user; `budget_public_keys/{me}` + `budget_keys/{me}` in a last batch of their own | ⚠️ batches of 500 (keys last, so a failed reset stays locked and can be retried) |

## Queries
| Query | Endpoint | Allowed by |
| --- | --- | --- |
| `get budget_keys/{me}` | `getLockedBudget` (Budget gate), `createBudget`, `createKeyPair`, `changeBudgetPassphrase`, `replaceRecoveryKey` (transaction reads) | read: self |

## Access matrix
| Actor \ operation | read | create (valid, none yet) | update keeping `keyId` / `createdAt` / `wrappedPrivateKey` | add a missing `wrappedPrivateKey` | update changing `keyId` / `createdAt`, or changing / removing `wrappedPrivateKey` | write invalid envelope | delete |
| --- | --- | --- | --- | --- | --- | --- | --- |
| unauthenticated | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| other user | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| self | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ |

A create of an existing doc is an update, so a second onboarding (new `keyId`) is denied (K2, K3).

## Known gaps
- The rules do not require `wrappedPrivateKey` and `budget_public_keys/{me}` to be written together; the client writes both in one transaction (`createBudget`, `createKeyPair`).
- A stored `wrappedPrivateKey` that does not unwrap (corrupt) cannot be replaced (K3): the budget opens without a private key (`openBudget` reports the error) until a reset.

## Rules
```rules
// ==========================================
// BUDŻET: KLUCZE (BUDGET_KEYS)
// ==========================================
match /budget_keys/{uid} {
  function isValidBudgetKeys() {
    let data = request.resource.data;
    return request.resource.data.keys().hasOnly([
      'salt', 'iterations', 'keyId', 'passphraseWrappedKey', 'recoveryWrappedKey', 'wrappedPrivateKey', 'createdAt', 'updatedAt'
    ]) &&
    data.keys().hasAll([
      'salt', 'iterations', 'keyId', 'passphraseWrappedKey', 'recoveryWrappedKey', 'createdAt', 'updatedAt'
    ]) &&
    data.salt is bytes && data.salt.size() == 16 &&
    data.iterations is int && data.iterations >= 600000 &&
    data.keyId is string && data.keyId.size() > 0 && data.keyId.size() <= 64 &&
    data.passphraseWrappedKey is bytes && data.passphraseWrappedKey.size() <= 128 &&
    data.recoveryWrappedKey is bytes && data.recoveryWrappedKey.size() <= 128 &&
    (!('wrappedPrivateKey' in data) || (data.wrappedPrivateKey is bytes && data.wrappedPrivateKey.size() <= 256)) &&
    data.createdAt is number && data.updatedAt is number;
  }

  allow read, delete: if isAuthenticated() && request.auth.uid == uid;
  // K2: `create` applies only to a missing doc; an existing one is an `update`
  allow create: if isAuthenticated() && request.auth.uid == uid && isValidBudgetKeys();
  // K3: re-wrap only; wrappedPrivateKey may only be added while missing
  allow update: if isAuthenticated() && request.auth.uid == uid && isValidBudgetKeys() &&
    request.resource.data.keyId == resource.data.keyId &&
    request.resource.data.createdAt == resource.data.createdAt &&
    (!('wrappedPrivateKey' in resource.data) ||
      request.resource.data.get('wrappedPrivateKey', null) == resource.data.wrappedPrivateKey);
}
```

## Tests
- `firestore-tests/budget/budget_keys.spec.ts` — onboarding transaction (also with the key pair), own read, re-wrap update, adding a missing `wrappedPrivateKey` with the public key, changing / removing it denied, second onboarding (new `keyId`) denied, other users / anonymous denied, invalid envelope (extra field, wrong salt size, too few iterations, oversized key or private key) denied, own delete.
- `packages/planning/src/api/budget/endpoints.emu.spec.ts` (`npm run test:emulator`) — onboarding through the API module against the real rules (with the key pair), second onboarding fails, unlock with the passphrase, the recovery key and a remembered key (private key available), the key pair created at the first unlock of keys before #278 and retried after a failure, change passphrase (with either) and new recovery key re-wrap without touching other documents or the key pair, a stale `keyId` is refused, reset deletes the keys and the public key, another user denied.
