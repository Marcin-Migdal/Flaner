# Loading dashboard widgets from separate micro-frontends

Research for #385 (part of #363). Code references are to `develop` at `1b8c3ab7`; library behaviour was read from the installed versions (`@module-federation/vite` 1.23.5, `@module-federation/runtime` 2.9.2). Measured on 2026-12-23.

## Recommendation

**Each remote exposes one module per widget (`planning/BudgetSummaryWidget`), and `core` keeps a small static catalogue of widgets and loads only those on the user's dashboard**, each inside its own error boundary and `Suspense`.

- **It fits the code we have.** `lazyProvider(alias, expose)` already loads a remote component. No new dependency, no manifest and no change to the federation setup is needed.
- **Loading by widget is cheap, with one exception.** Every page already downloads about 221 kB gzip from the remotes for the menu and notifications. Eight realistic widgets add an estimated 80–90 kB on top. Reusing today's `BudgetGate` in a widget would add about 99 kB more, so the Budget widgets need their own light locked state.
- **A broken remote does not affect the others.** In a browser test, a remote that was down or hanging left the other remotes' widgets working. `core` must add three things: a boundary per widget, a "taking too long" state and a retry.
- **The three Budget widgets should share one unlock**, held in a module-level store in `planning` instead of React state inside `planning`'s `App`. This lets the key outlive leaving the Budget, so it is a product and security decision (see "Budget unlock").
- **Old `core` with new remotes is a normal state, not an edge case**, because the service worker keeps the old host until the user accepts the refresh. The widget contract must therefore only ever grow.

## How a widget is exposed and loaded

Remotes list their exposes in `vite.config.ts` (`packages/community/vite.config.ts:32-38`, `packages/planning/vite.config.ts:32-37`, `packages/tools/vite.config.ts:32-36`). `core` has no build-time list: it registers all five remotes at runtime from `MFE_REGISTRY` (`packages/core/src/mf.ts:8-10`). A widget therefore needs one new line in the remote's `exposes`, and `core` can load it with `loadRemote("planning/BudgetSummaryWidget")` ([runtime API](https://module-federation.io/guide/runtime/runtime-api)).

What exists in `core` to build on:

| Helper | Behaviour | Use for widgets |
| :--- | :--- | :--- |
| `lazyProvider` (`mf.ts:33-41`) | `React.lazy`, throws `RemoteLoadError`, records an `mf.remote.load` span | Yes, with a retry added |
| `loadMfeNavigation` (`mf.ts:61-74`) | 8 s timeout, then an empty list; the failure is only a console warning | Pattern for the timeout |
| `loadFromEveryMfe` (`loadNotificationTargets.ts:8-16`) | Asks all five remotes, silently ignores failures | No: it contacts remotes that are not needed and hides errors |

## What opening Start downloads

### Method

Production builds of all six apps were served locally and opened in Chromium 156. Remote modules were loaded through the real federation runtime, and the gzip size of every requested file was summed. Remotes had temporary probe widgets (not committed): each used the real data and translation hooks and a few `ui-components`. They were loaded but not rendered with data, because the test page was signed out. **Final widgets will be larger**, so read the numbers as a floor and as a comparison between options.

### Results

| Step | gzip |
| :--- | ---: |
| Host (`core`), login page, all files | 707 kB (precached by the service worker after the first visit) |
| Menu: `./navigation` of four remotes | 187 kB |
| Notifications: `./notificationTargets` + `./notificationAnswers` of five remotes | 35 kB |

The last two rows are paid today on every page (`ShellLayout.tsx:95-116`, `:86`). They already include each remote's `remoteEntry.js` and base chunks, so a widget adds only its own code:

| Widget probe, alone, after the menu has loaded | gzip |
| :--- | ---: |
| Friends | 23 kB |
| Groups | 23 kB (1 kB if Friends is loaded) |
| Calendar | 12 kB |
| Splits | 9 kB |
| Budget, own light locked state | 44 kB |
| Budget, wrapped in today's `BudgetGate` | 150 kB |
| Spooler | 4 kB |
| **All of the above without `BudgetGate`** | **81 kB** |
| All of the above with `BudgetGate` | 180 kB |

Only one Budget widget was probed. The other two share most of its code (crypto, data access), so the estimate for all eight is 80–90 kB; that range is an estimate, not a measurement.

`BudgetGate` is expensive because it statically imports onboarding and the unlock forms (`BudgetGate.tsx:10-11`), which pull in an 84 kB shared chunk with the form and validation code.

Translations are extra. A Polish user also downloads English, the fallback language (`packages/core/src/i18n/i18n.ts:12`):

| Namespace | pl + en, gzip | Loaded today on every page? |
| :--- | ---: | :--- |
| `planning` | 48 kB | Yes, the menu uses `planning:` labels (`ShellLayout.tsx:106`) |
| `community` | 6 kB | No |
| `tools` | 6 kB | No |

### Loading only what is on the dashboard

A dynamic load per widget is enough: nothing is fetched until `loadRemote` is called for that expose. `core` should start the loads as soon as it knows the saved layout. On a phone, widgets below the fold can wait until they approach the viewport; given the sizes above, this saves Firestore reads more than bytes.

`preloadRemote` is not needed. Its documented examples use `mf-manifest.json` ([runtime API](https://module-federation.io/guide/runtime/runtime-api)), which the plugin does not emit by default ([README](https://github.com/module-federation/vite/blob/main/README.md)) and our builds do not produce.

## When a remote fails

### Test results

Same setup, with the `planning` server made to fail while widgets from three remotes loaded at once:

| Failure | `planning` widget | Other remotes | After the server recovers |
| :--- | :--- | :--- | :--- |
| `remoteEntry.js` returns 503 or drops the connection | Rejects at once (`RUNTIME-008`) | Load normally | A new `loadRemote` call works, no reload |
| Only the widget's chunk fails | That widget rejects; another `planning` widget loads | Load normally | A new call works |
| `remoteEntry.js` never answers | Stays pending; the runtime has no timeout here | Load normally | A new call **still hangs**: it waits for the same pending request |
| The expose does not exist | Rejects: `Module ./X does not exist in container.` | Load normally | Not applicable |

The last hang follows from the runtime, which keeps one pending promise per remote and removes it only on rejection (`runtime-core/dist/utils/load.js:171-241`). The timeout in `core` can therefore change what the user sees, but cannot restart the request.

The docs warn that the default `version-first` share strategy loads remote entries at startup, so an unreachable remote can break it ([shareStrategy](https://module-federation.io/configure/shareStrategy.html)). We use that default, but the problem did not occur: opening `core` requested no remote, and loading one remote did not wait for the others. The likely reason is that `core` registers remotes at runtime, after the shared modules are set up; this explanation was not verified.

### What `core` needs around each widget

1. **An error boundary per widget.** The Start route has none (`router.tsx:53-56`; only the MFE routes do, `:57-61`), so a widget that throws would replace the whole page. The repo has no reusable component boundary: `MfeRouteErrorBoundary` works only for routes. `Sentry.ErrorBoundary` from the installed `@sentry/react` covers this ([docs](https://docs.sentry.io/platforms/javascript/guides/react/features/error-boundary/)).
2. **A `Suspense` per widget.** Without it, one loading widget (or its translations) replaces the whole page with the shell's loader (`ShellLayout.tsx`, around `<Outlet />`).
3. **A slow state.** After about 8 s (the value the menu uses), show "This is taking longer than usual". Keep waiting, so a late widget still appears.
4. **Retry.** `React.lazy` caches a rejected promise and never calls the loader again ([React docs](https://react.dev/reference/react/lazy)), so the retry button must create a new lazy component, not just reset the boundary. If the retry fails too, offer a page reload: after a redeploy, an open tab holds the old `remoteEntry.js`, whose chunk names may no longer exist. Vercel's Skew Protection would address this only on paid plans ([docs](https://vercel.com/docs/skew-protection)).

Browsers may differ on retry. The HTML standard used to require failed module loads to be remembered, and changed only in July 2026 ([whatwg/html#10327](https://github.com/whatwg/html/pull/10327)). Retry worked in Chromium 156; Firefox and Safari were not tested. This is another reason for the reload fallback.

The official [retry plugin](https://module-federation.io/plugin/plugins/retry-plugin) would add automatic retries and a dependency. It is not needed for the MVP.

### Reporting to Sentry

Errors caught by a boundary already reach Sentry through React's root handler (`packages/core/src/bootstrap.tsx:63-67`), and load failures carry the remote's name in `RemoteLoadError`. One gap: the `mfe` tag comes from the URL (`initSentry.ts:24-32`), so **every widget error on Start would be tagged `core`**. The boundary should add `widget` and `remote` tags. A slow load that never fails is not an error and needs its own log line if we want to see it.

A widget should not be loaded through React Query: its global error handler shows a toast for every failed query (`createQueryClient.ts:30-42`), on top of the message in the widget. The same applies to a widget's **data** queries: three widgets failing together would show three toasts.

## Version differences between `core` and a remote

Each app deploys as a separate job (`.github/workflows/deploy-vercel.yml`), so versions differ for a few minutes on each release. The service worker makes the gap much longer: `core` is served from the precache and a new version waits for the user to accept the toast (`sw.ts:10-19`), while `remoteEntry.js` is fetched from the network first (`sw.ts:40-54`). **An old host with new remotes can last as long as the user ignores the toast.**

| Consequence with an old `core` | Why | What to do |
| :--- | :--- | :--- |
| A new widget is unknown to `core` | The catalogue ships with `core` | Skip unknown ids in the saved layout; never delete them |
| A new widget may miss some styles | See "Styles" | Accept: the next refresh fixes it |
| A widget using a new export of `@flaner/shared` can crash | `shared` is a singleton (`vite.federation.ts:11-16`) and its version is always `0.0.1`, so the version check cannot detect the difference | The boundary catches it; its message can suggest a refresh |

The reverse case, a new `core` with an old remote, gives the "does not exist in container" error, which the boundary also catches. Renaming or removing an expose breaks old hosts, so exposes should only be added, and widget props should stay few and optional (for example `size`).

## What a widget needs outside its app

| Need | State today | Work |
| :--- | :--- | :--- |
| Translations | `core` loads any remote's namespace from that remote's address (`i18n.ts:25-33`), and `i18next` is shared. The hook suspends while loading ([docs](https://www.i18next.com/react/latest/usetranslation-hook)) | None beyond the per-widget `Suspense` |
| Query client | One client in `core` (`App.tsx:11-14`); React Query is a singleton | None. Widgets using the app's own hooks share its cache, so opening the app reuses the data |
| Signed-in user, Firebase, router, toasts | Shared singletons (`vite.federation.ts:3-21`) | None |
| Styles | Remotes ship no CSS with their exposes. `core`'s stylesheet is generated from every remote's source (`packages/core/src/index.css:3-8`) | None |
| Tooltips and other `ui-components` contexts | `ui-components` is **not** shared; each remote bundles its own copy, so a provider in `core` is invisible to a widget | A widget with tooltips brings its own `TooltipProvider`, as `tools` does (`packages/tools/src/App.tsx:8`) |
| Links | `BudgetGate` builds links relative to the current route (`BudgetGate.tsx:32`), which is wrong on `/` | Widgets use absolute paths |

### Budget unlock

The unlocked key is React state inside `BudgetProvider`, mounted by `planning`'s `App` (`packages/planning/src/App.tsx:10`, `BudgetContext.tsx:13-18`). Two things follow:

- Leaving `planning` unmounts the provider and drops the key. **Going from an unlocked Budget to Start locks it**, unless the device is remembered.
- A widget on Start is outside that provider, and three widgets with a provider each would have three separate locks.

`BudgetGate` should not be reused in a widget. Besides its size, it starts the recurring sync, which reads several months and can write (`BudgetGate.tsx:15-19`), and it shows full-page forms.

| Option | One unlock for three widgets? | Trade-off |
| :--- | :--- | :--- |
| **A. Module-level store in `planning`** (recommended). `useBudgetSession` reads it through `useSyncExternalStore`; `BudgetProvider` goes away | Yes, and the Budget app shares it too | The key stays in memory until reload, sign-out or "Lock budget", not just while `planning` is open |
| B. Remembered device only. Each widget opens the key from IndexedDB | In effect yes, but only on remembered devices | No longer-lived key. Everyone else always sees a locked widget, even just after unlocking the Budget |
| C. One provider in `core` around the dashboard | Yes, on Start only | `core` would hold a Budget concept; the Budget app keeps a separate lock |
| D. Key in the React Query cache | Yes | Mixes a secret with cached data that tools and persistence may read |

Option A works because the app and its widgets come from the same remote and so run the same module instance. This follows from how the build shares chunks (`BudgetContext` was a single chunk used by the probes) but was not tested with a real unlock. The change is small: besides the context file, only `BudgetGate`, `ResetBudgetDialog` and `BudgetSecuritySection` use the session.

With option A, these must hold:

- **Automatic opening on a remembered device** moves out of `BudgetGate` into a shared hook that runs once for all three widgets.
- **The ownership check stays.** `BudgetGate.tsx:37-44` drops a key that belongs to another user or was replaced by a reset. It must run wherever the key is read, because a sign-out in another tab does not reload this one (`QueryCacheReset.tsx:5-8`). The normal sign-out reloads the page and clears memory.
- **A locked widget** shows a short message and one button that leads to the Budget's own unlock screen. After unlocking there, all three widgets are open on return to Start. Unlocking inside a widget is possible, but the form should then load on click, to keep its ~99 kB out of Start.

ADR 0002 says that an XSS or a compromised dependency can read data while the Budget is unlocked. Option A lengthens that time, so the ADR should be updated if it is chosen.

## Offline

The service worker already caches what widgets need, with no widget-specific rule: `remoteEntry.js` (network first, 2 s, then cache), remote chunks and translations (`sw.ts:25-69`). In the test, after one online visit all servers were stopped and the page reloaded: `core` opened, **widgets loaded before worked, and widgets never loaded before failed**. The boundary should therefore say "not available offline" when `navigator.onLine` is false.

Limits found in the code, not tested:

- **Remote entries expire after one day** (`sw.ts:47-52`). After a longer time offline, widgets may load once and then stop. Menu and apps have the same limit today. Raising it to 30 days, like the chunks, is a one-line change.
- **The chunk cache holds 150 files** (`sw.ts:63-66`). The builds of `community`, `planning` and `tools` alone have 213 files in `assets`, and old versions stay until evicted. Start is opened often, so its files should survive, but the limit is worth raising.
- **Data differs by widget.** Firestore keeps an offline cache (`firebase.ts:49-60`), so widgets with live listeners (Friends, Groups, Calendar, Splits) can show their last data. Spooler and Budget use plain queries. React Query pauses those when the browser goes offline, and they stay "pending" ([docs](https://tanstack.com/query/latest/docs/framework/react/guides/network-mode)), so such a widget would show a skeleton forever unless it checks for the paused state.

## Options

### 1. One expose per widget, catalogue in `core` (recommended)

`core` holds a list such as `{ id: "budget-summary", remote: "planning", expose: "BudgetSummaryWidget", sizes, titleKey }`.

- The picker, the default dashboard and the layout validation work without contacting any remote, also when one is down.
- A failed widget still has a name and a size, so its place in the grid is kept.
- Adding a widget means changing both the remote and `core`. In one repository that is one pull request.

### 2. One `./widgets` expose per remote, listing its widgets

The remote exports metadata and a lazy loader per widget, like `notificationTargets`.

- The owner app defines everything, and a new widget does not need a new `core`.
- The download is almost the same: the lists were 0.2–0.7 kB each.
- `core` must load the list before it knows a widget's name or size, so if a remote is down, its widgets are nameless in both the grid and the picker. The styles of a new widget would still need a new `core`.

This becomes better if widgets are ever added often or by separate teams.

### 3. Widgets built into `core`

Move widget code to `core` or a shared package. There is no remote to fail, but `core`'s bundle grows on every page against its budget (`packages/core/project.json`), and each app's queries and the Budget crypto would have to move or be duplicated. This goes against the package rules. Not recommended.

### 4. Reuse whole app views in the grid

No new exposes, but views bring page headers, dialogs and heavy code, and do not fit widget sizes. Not recommended.

## Not verified

- Final widget sizes and real network times; tests ran on localhost with probe widgets.
- Rendering with a signed-in user, including the shared Budget unlock.
- Retry and offline behaviour in Firefox, Safari and installed iOS apps.
- Offline for more than a day, and eviction from the 150-file cache.
- That Vercel returns 404 for old chunks after a redeploy on the current plan.
