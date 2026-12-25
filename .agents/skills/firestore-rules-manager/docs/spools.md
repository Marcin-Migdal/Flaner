# spools/{spoolId}

Filament spools (MFE `tools`, Spooler). User-owned documents — see `_global.md` → Pattern: user-owned documents. Each spool keeps its print history in the `prints` subcollection.

## Invariants
- **I1** A spool and its prints are visible and editable only by the spool's owner.
- **I2** Recording a print and changing `currentWeight` happen in one transaction; undoing a print reverts both.
- **I3** One lifecycle rule (`packages/tools/src/utils/spoolLifecycle`): a spool is finished at 0 g; `finishedAt` is stamped on the transition, kept while it stays finished and cleared when it gets weight back. A print takes at most what the spool has; the rest (carryover) is returned to the caller for the next spool.

## Schema
| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | string | ✓ | == doc id |
| `userId` | string | ✓ | owner |
| `templateId` | string \| null | ✓ | `null` after the template is deleted |
| `name` | string | ✓ | |
| `initialWeight`, `currentWeight` | number (g) | ✓ | |
| `isFinished` | boolean | ✓ | `currentWeight <= 0` (I3) |
| `finishedAt` | number (ms) \| null | ✓ | set when the spool becomes finished (I3) |
| `createdAt` | number (ms) | ✓ | |
| `material`, `type`, `colorName`, `colorHex` | string | ✓ | denormalized from the template |

**TS type:** `packages/tools/src/api/spools/types.ts#FilamentSpool`

## Write flows
Endpoints: `packages/tools/src/api/spools/endpoints.ts`, `templates/endpoints.ts`.

| Flow | Endpoint | Writes | Atomic |
| --- | --- | --- | --- |
| Add | `addSpool` | set spool | – |
| Edit | `editSpool` | read spool, update spool (`finishedAt` kept while still finished) | ✅ transaction |
| Record print | `recordSpoolUsage` | read spool, update `currentWeight` / `isFinished` / `finishedAt`, set `prints/{id}`; returns the spool + carryover from that read | ✅ transaction |
| Undo print | `undoLastPrint` | read print, update weight, delete `prints/{id}` | ✅ transaction (print re-read inside) |
| Mark finished | `markSpoolAsFinished` | read spool, update to 0 g (the rest is discarded) | ✅ transaction |
| Delete | `deleteSpool` | delete all `prints`, then the spool (last: the `prints` rules read it) | ❌ sequential batches of ≤450 (`deleteInBatches`) |
| Template edited / deleted | `editTemplate` (propagate), `deleteTemplate` | update denormalized fields / `templateId: null`, or delete spools with their `prints` | ✅ batch / ❌ sequential batches (delete) |

## Queries
| Query | Endpoint | Allowed by |
| --- | --- | --- |
| `userId == me` | `fetchSpools` | read: owner |
| `userId == me && isFinished == false` (equality only: no composite index) | `fetchActiveSpools` | read: owner |
| `userId == me` limit 1 | `fetchHasSpools` | read: owner |
| `userId == me && isFinished == false` limit 1 (equality only: no composite index) | `fetchHasActiveSpool` | read: owner |
| `userId == me && templateId == X` | `fetchAssociatedSpools`, `editTemplate`, `deleteTemplate` | read: owner |

## Rules
```rules
// ==========================================
// SZPULE FILAMENTU (SPOOLS)
// ==========================================
match /spools/{spoolId} {
  allow read, delete: if isOwner(resource.data);
  allow create: if isOwner(request.resource.data);
  allow update: if isOwner(resource.data) && isOwner(request.resource.data);

  {{subcollections}}
}
```

## Tests
- `firestore-tests/tools/tools.spec.ts` — CRUD and queries for the owner, other user denied, hand-over denied.

---

## Subcollection: prints

**Path:** `/spools/{spoolId}/prints/{printId}`

### Schema
| Field | Type | Required |
| --- | --- | --- |
| `id` | string (== doc id) | ✓ |
| `usedWeight` | number (g), what the print took from this spool (≤ its weight; the carryover is not included) | ✓ |
| `createdAt` | number (ms) | ✓ |

**TS type:** `packages/tools/src/api/spools/types.ts#SpoolPrint`

### Queries
| Query | Endpoint | Allowed by |
| --- | --- | --- |
| list `prints` | `fetchSpoolPrints`, `deleteSpool`, `deleteTemplate` | read: spool owner |
| order by `createdAt desc` limit 1 | `fetchLastPrint` (`undoLastPrint`, undo button state) | read: spool owner |

### Access matrix
| Actor \ operation | read | write |
| --- | --- | --- |
| spool owner | ✅ | ✅ |
| other user | ❌ | ❌ |

### Rules
```rules
// Podkolekcja historii wydruków
match /prints/{printId} {
  allow read, write: if isAuthenticated() &&
    get(/databases/$(database)/documents/spools/$(spoolId)).data.userId == request.auth.uid;
}
```

### Tests
- `firestore-tests/tools/tools.spec.ts` — record / undo print transactions, delete with history, other user denied.
