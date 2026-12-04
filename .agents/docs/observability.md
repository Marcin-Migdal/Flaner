# Observability (Sentry)

Errors, performance and error replays of the whole app (host + every MFE) go to one Sentry project (#214). The Sentry org / project, alerts and uptime monitors are set up by hand (#74).

## Off unless `VITE_SENTRY_DSN` is set

- The SDK starts in the host only (`packages/core/src/sentry.ts` → `utils/initSentry`), before the router is created and before the first render. Remotes run in the same window, so this covers every MFE; MFEs have no Sentry code of their own.
- Without `VITE_SENTRY_DSN` (local dev, emulators, E2E, unit tests) `initSentry` does nothing: no request goes to Sentry, React keeps its default root error handlers, and every `@sentry/react` call in the code (capture, spans, breadcrumbs) is a no-op.
- To try Sentry locally, put `VITE_SENTRY_DSN` in your `.env`. Events are still dropped by `allowUrls` unless the page is served from a `flaner*.vercel.app` domain, so a local test mostly means a Preview deployment.

## What is reported

| Source | How |
| :--- | :--- |
| Failed query / mutation / listener | Global `QueryCache` / `MutationCache` `onError` → `logError` → `captureException` |
| `window` `error` / `unhandledrejection` | The host's listeners in `bootstrap.tsx` → `logError` (Sentry's own `GlobalHandlers` integration is off, so nothing is reported twice) |
| React root errors | `createRoot(..., { onUncaughtError, onCaughtError, onRecoverableError })` → `Sentry.reactErrorHandler` (with the component stack; still printed to the console) |
| MFE route errors | `MfeRouteErrorBoundary` → `logError("route", …)` (a render error, e.g. a `lazyProvider` remote, is captured first by React's `onCaughtError`; Sentry then skips the repeat, so that event has no `scope` tag) |
| Remote that fails to load | `RemoteLoadError` (`mf.ts`): message `Failed to load remote module <remote>/<expose>`, field `remote`, the original error as `cause` |
| Service worker registration failure | `registerSW({ onRegisterError })` → `logError` |

`logError` reports each error object once (a `WeakSet`), and Sentry also skips an exception object it has already captured.

### Tags and user

- `scope` (`query` / `mutation` / `listener` / `route` / `global`), `operation` (query key, mutation key), `code` (Firebase error code): set by `logError`.
- `mfe` (first path segment if it names an MFE, else `core`) and `route` (`location.pathname`): added to every event in `beforeSend`, so no call site sets them.
- `environment`: `production` on `flaner.vercel.app`, `development` on `flaner-dev.vercel.app` (and localhost), `preview` elsewhere.
- `release`: `VITE_SENTRY_RELEASE`, the commit SHA the *Deploy Vercel* workflow builds (a PR's head commit); the source maps are uploaded under the same release.
- User: `{ id: uid }` only, set on every auth state change.

### Privacy

- `dataCollection` turns off user info, cookies, headers, bodies and query params (SDK v11's replacement for `sendDefaultPii: false`).
- `beforeSend` / `beforeSendTransaction` / `beforeSendLog` scrub the whole event or log: emails → `[email]`, JWTs and secret URL params (`oobCode`, `apiKey`, `key`, `code`, `token`, `access_token`, `id_token`, `refresh_token`) → `[token]`.
- Never in Sentry: mutation variables, document contents, emails. Breadcrumbs carry mutation names only.

### Noise filters

- `allowUrls`: `https://flaner*.vercel.app/` (host and remotes, PROD, DEV, Preview).
- `ignoreErrors`: `ResizeObserver loop`, `auth/popup-closed-by-user`, plain network failures (`Failed to fetch`, `NetworkError when attempting to fetch resource.`, `Load failed`), `AbortError`, Firestore `client is offline`. A failed remote is still reported: it arrives as a `RemoteLoadError`.

## Performance

- `reactRouterBrowserTracingIntegration` (`@sentry/react/react-router`, supports React Router v6-v8) + `wrapCreateBrowserRouter` in `router.tsx` + `wrapUseRoutes` for routes mounted from a remote (`lazyMfeRoutes`): page loads and navigations are named after the matched route, with Web Vitals (LCP, INP, CLS, TTFB).
- Firestore is WebChannel traffic, invisible to fetch instrumentation, so `createQueryClient` times it once for the whole app: each query fetch is a `firestore.query` span, each mutation a `firestore.mutation` span, named by the key's first segment (whole key in the `operation` attribute).
- `useRealtimeQueryData`: a `firestore.listen` span until the listener's first data or error.
- `mf.ts`: an `mf.remote.load` span per remote module load (`remoteEntry.js` + the exposed module).
- `tracesSampleRate`: 0.2 on production, 1.0 elsewhere. `tracePropagationTargets: []`: no own backend, and tracing headers on Firebase requests could break CORS.

## Replay

Only sessions with an error (`replaysOnErrorSampleRate: 1`, `replaysSessionSampleRate: 0`), with all text masked and media blocked.

## Logs

- `consoleLoggingIntegration({ levels: ["warn", "error"] })`: every `console.warn` / `console.error` in the window (host and every MFE) also goes to Sentry Logs (#243). The console still prints it; call sites keep plain `console.*` and never import Sentry for this.
- `beforeSendLog` adds the `mfe` and `route` attributes (same values as the event tags) and runs the same scrub as `beforeSend`.
- SDK v11 has no `enableLogs` option: adding the integration is what turns Logs on.
- Skipped: `info`, `log`, `debug` (so `logError`'s `console.info`, which carries `meta` and `uid`, is never sent), and any log whose message starts with `LOG_ERROR_PREFIX` (`[flaner]`, from `logError.ts`). `logError` and the React root error handler in `bootstrap.tsx` print their error as `console.error(LOG_ERROR_PREFIX, error)`: that error is already an Issues event, so it is not duplicated in Logs.
- Logs count against the plan's own Logs quota (#74).

## Source maps (CI)

- `vite.sentry.ts` adds `@sentry/vite-plugin` to every app's Vite build, only when `SENTRY_AUTH_TOKEN` is set. It injects debug IDs, turns on hidden source maps, uploads them, and never writes the `.map` files to the output (`deleteSourcemapsAfterUpload: true`, the v11 option behind `filesToDeleteAfterUpload`), so no map is deployed.
- Builds run in *Deploy Vercel* (GitHub Actions); the `vercel build` step gets the variables below. Local builds and PR builds without the secret build as before.

## Env vars and secrets

| Name | Where | Type |
| :--- | :--- | :--- |
| `VITE_SENTRY_DSN` | Vercel, host project `flaner`, Production + Preview | Config (public by design), never Sensitive |
| `SENTRY_AUTH_TOKEN` | GitHub Actions secret | Secret. Not a Vercel var: Sensitive Vercel vars reach a prebuilt CI build as `[SENSITIVE]` |
| `SENTRY_ORG`, `SENTRY_PROJECT` | GitHub Actions variables | Plain values |
| `VITE_SENTRY_RELEASE` | Set by the workflow on the `vercel build` step | Commit SHA, not configured anywhere |

## Why `@sentry/react` is not a federated shared module

Remotes reach Sentry only through `@flaner/shared/utils` / `hooks`, which are singletons served by the host, so the host's SDK copy is the one that runs. A remote's fallback copy would still report through the same client: the SDK keeps its state on a global carrier keyed by its version, and the monorepo has one version.

## Content Security Policy

`packages/core/vercel.json` (report-only today):

- `connect-src` allows `https://*.ingest.de.sentry.io` (the project is in the EU region).
- `worker-src` allows `blob:` (Replay compresses in a worker built from a blob URL).

# Bundle size budgets (CI)

Sentry shows real-user performance after a deploy; the bundle size budget catches a regression before merge (#215).

- Every app (`core` + each remote) has a `bundle-size` target. Its budget is in `packages/<app>/project.json` → `targets.bundle-size.options`: `entryKb` and `totalKb`, gzip kB. The command (`scripts/bundle-size.mjs`) and `dependsOn: ["build"]` come from `nx.json` → `targetDefaults`; its `inputs` include the script, so a change to the script re-checks every app.
- `entry`: what loads first. For a remote that is `remoteEntry.js`, for `core` the JS/CSS that `index.html` references. `total`: every `.js` / `.css` in `dist` (the `@mf-types` bundle excluded). A remote's total includes its fallback copies of the shared libraries (Firebase, React), which the host normally serves.
- CI: the *Bundle size* job in `ci.yml` runs `nx affected -t bundle-size`, so only affected apps are built and measured. The budget lives in the app's own `project.json`, so raising it makes that app affected and re-runs its check.
- Run locally: `npx nx run <app>:bundle-size`.

## Reading a failure

The job prints one line per metric, `ok` or `OVER`:

```
OVER planning total: 843.3 kB gzip (budget 800 kB)
```

The size is this PR's build; the budget is the last accepted size plus a margin. Find what grew: a new dependency, a heavy import pulled into a shared chunk, or a library that should be a federated singleton (`vite.federation.ts`).

## Raising a budget

Only when the growth is intended. Run `npx nx run <app>:bundle-size`, set the budget in `packages/<app>/project.json` to the new size plus about 10% (rounded up), and say why in the PR. The diff of `project.json` is the reviewed change. Initial budgets (2026-12): `develop` sizes + 10%.
