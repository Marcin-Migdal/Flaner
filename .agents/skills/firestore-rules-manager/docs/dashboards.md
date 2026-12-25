# dashboards/{uid}

The user's dashboard on Start (`core`, spec #399): which widgets they keep, where each stands on the phone and the desktop grid, their quick actions, and the new-widget announcements they dismissed. One doc per user (doc id == uid). It is not a part of the profile, because every signed-in user can read profiles and the set of widgets tells which apps someone uses.

## Invariants
- **D1** Only the user reads, writes and deletes their own dashboard.
- **D2** The doc has the documented fields and types only, and its lists are limited in length: at most 50 widgets, 50 quick actions and 200 dismissed widgets.
- **D3** Widget and quick action ids are not checked: an older version of Flaner writes back the ids it does not know.
- **D4** A doc without `arrangement` means that the user has never edited the dashboard, so `arrangement` is optional; when present, it is whole (widgets and quick actions).

## Schema
| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `arrangement` | map: `widgets` (list ≤ 50 of `{ id, phone, desktop }`, both places `{ x, y, w, h }` in grid cells), `quickActions` (list ≤ 50 of ids, in order) | – | missing = never edited; always replaced as a whole |
| `dismissedWidgets` | list ≤ 200 of widget ids | – | new widgets whose announcement was dismissed |

**TS type:** `packages/core/src/api/dashboards/types.ts#DashboardDoc`

## Write flows
| Flow | Endpoint | Writes | Atomic |
| --- | --- | --- | --- |
| "Done" in the edit mode of Start, when something changed | `packages/core/src/api/dashboards/endpoints.ts#saveDashboardArrangement` | set `arrangement` (`mergeFields`: replaced as a whole, `dismissedWidgets` left alone) | single write |
| ✕ on the announcement of new widgets, or edit mode opened while it shows | `packages/core/src/api/dashboards/endpoints.ts#dismissWidgets` | set `dismissedWidgets` (`merge`, `arrayUnion` of the announced ids; `arrangement` left alone) | single write |

## Queries
| Query | Endpoint | Allowed by |
| --- | --- | --- |
| `get dashboards/{me}` (may not exist), from the server | `getDashboard` | read: self |
| the same from the device's cache, only with an `arrangement` | `getDashboardFromDevice` | none: does not reach the server |
| listen to `dashboards/{me}` while Start is open (states confirmed by the server) | `subscribeToDashboard` | read: self |

## Access matrix
| Actor \ operation | read | create / update (valid) | write of a wrong shape or over the limits | delete |
| --- | --- | --- | --- | --- |
| unauthenticated | ❌ | ❌ | ❌ | ❌ |
| other user | ❌ | ❌ | ❌ | ❌ |
| self | ✅ | ✅ | ❌ | ✅ |

## Known gaps
None.

**Accepted risks**
- **R1** The entries of the lists are not checked, only their number: rules cannot loop over a list. A user can only spoil their own dashboard.

## Rules
```rules
// ==========================================
// START: DASHBOARD (DASHBOARDS)
// ==========================================
match /dashboards/{uid} {
  function isListUpTo(value, limit) {
    return value is list && value.size() <= limit;
  }

  function isValidArrangement(arrangement) {
    return arrangement is map &&
      arrangement.keys().hasOnly(['widgets', 'quickActions']) &&
      arrangement.keys().hasAll(['widgets', 'quickActions']) &&
      isListUpTo(arrangement.widgets, 50) &&
      isListUpTo(arrangement.quickActions, 50);
  }

  function isValidDashboard() {
    let data = request.resource.data;
    return request.resource.data.keys().hasOnly(['arrangement', 'dismissedWidgets']) &&
      (!('arrangement' in data) || isValidArrangement(data.arrangement)) &&
      (!('dismissedWidgets' in data) || isListUpTo(data.dismissedWidgets, 200));
  }

  allow read, delete: if isAuthenticated() && request.auth.uid == uid;
  allow create, update: if isAuthenticated() && request.auth.uid == uid && isValidDashboard();
}
```

## Tests
- `firestore-tests/dashboards/dashboards.spec.ts` — own read (also of a missing doc), create, replace, dismiss and delete; other users / anonymous denied; unknown ids accepted; wrong shapes and too many entries denied.
- `packages/core/src/api/dashboards/endpoints.emu.spec.ts` — a never edited dashboard read as empty; an arrangement saved, read back and replaced without touching `dismissedWidgets`; dismissed ids added without touching the arrangement or the earlier ids; the device's copy; another device's change and a rejected save through the listener; someone else's denied.
