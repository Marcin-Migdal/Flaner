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
| Widget that throws or does not load | `WidgetErrorBoundary` on Start → `logError("widget", …)`, the widget id in `operation` (`onCaughtError` captures it first, with the same tags: `utils/createCaughtErrorHandler`) |
| Failed query of a widget on Start | As any query, but with `meta: { widget: { id, remote } }`: the `widget` and `remote` tags and no toast |
| Quick action whose form or check throws or does not load | `QuickActionErrorBoundary` on Start → `logError("quickAction", …)`, the action id, or the module of the check, in `operation` (`onCaughtError` captures it first, so that event has no `scope` tag, like a route error) |
| Service worker registration failure | `registerSW({ onRegisterError })` → `logError` |

`logError` reports each error object once (a `WeakSet`), and Sentry also skips an exception object it has already captured.

### Tags and user

- `scope` (`query` / `mutation` / `listener` / `route` / `widget` / `global`), `operation` (query key, mutation key, widget id), `code` (Firebase error code): set by `logError`.
- `widget` (widget id) and `remote` (the app it comes from): errors of a widget on Start, where `mfe` is always `core`.
- `mfe` (first path segment if it names an MFE, else `core`) and `route` (`location.pathname`): added to every event in `beforeSend` (as tags) and to every span and log in `beforeSendSpan` / `beforeSendLog` (as attributes), so no call site sets them. Spans are streamed (SDK v11 default `traceLifecycle: 'stream'`), which skips `beforeSendTransaction` / `ignoreTransactions`: use `beforeSendSpan` / `ignoreSpans`.
- `environment`: `production` on `flaner.vercel.app`, `development` on `flaner-dev.vercel.app` (and localhost), `preview` elsewhere.
- `release`: `VITE_SENTRY_RELEASE`, the commit SHA the *Deploy Vercel* workflow builds (a PR's head commit); the source maps are uploaded under the same release.
- User: `{ id: uid }` only, set on every auth state change.

### Privacy

- `dataCollection` turns off user info, cookies, headers, bodies and query params (SDK v11's replacement for `sendDefaultPii: false`).
- `beforeSend` / `beforeSendSpan` / `beforeSendLog` scrub the whole event, span or log: emails → `[email]`, JWTs and secret URL params (`oobCode`, `apiKey`, `key`, `code`, `token`, `access_token`, `id_token`, `refresh_token`) → `[token]`.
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

`packages/core/vercel.json` (enforced, exact hosts only, #305; a host missing from it is blocked for users. Rollback: revert the file and redeploy the host):

- The SDK sends every envelope (errors, spans, logs, replays) to the same-origin `tunnel: "/monitoring"`; a `vercel.json` rewrite (before the SPA fallback) proxies it to `https://o4512534402433024.ingest.de.sentry.io/api/<project-id>/envelope/`, which authenticates it by the DSN in the envelope header. Ad blockers drop requests to `*.sentry.io` (`ERR_BLOCKED_BY_CLIENT`), not to the app's own origin. Covered by `connect-src 'self'`; the project id is copied by hand like the report URL below.
- `connect-src` allows the org's ingest host `https://o4512534402433024.ingest.de.sentry.io` (the project is in the EU region).
- `worker-src` allows `blob:` (Replay compresses in a worker built from a blob URL).
- Violations go to Sentry's security endpoint (`report-uri` + `report-to csp` with a `Reporting-Endpoints: csp="…"` header, same URL `https://o4512534402433024.ingest.de.sentry.io/api/<project-id>/security/?sentry_key=<public-key>`). `vercel.json` cannot read env vars, so the project id and public key are copied by hand from `VITE_SENTRY_DSN` (`https://<public-key>@o…ingest.de.sentry.io/<project-id>`) into both places. They show up as issues of the `flaner` project.
- One header serves PROD, DEV and Previews, so it lists both sets of remote origins (`flaner-<mfe>.vercel.app`, `flaner-<mfe>-dev.vercel.app`) and both Firebase auth domains. A new remote or third-party host needs a policy change in the same PR.

# Alerts and uptime (#74)

Everything runs on free tiers. Alerts go to the dedicated Flaner support mailbox (not a personal inbox); Sentry mails the org's members.

## Sentry

- Org `marcin-migda`, EU region (`de.sentry.io`), project `flaner` (React).
- Alerts (sentry.io → Alerts), each with an action filter `environment = production` (an `environment` field on the alert is refused until Sentry has seen that environment):
  - *Production: new issue or regression*: triggers on a first-seen or regressed issue.
  - *Production: error spike (>50 events/h in one issue)*: frequency filter, at most one mail per hour.
  - *Send a notification for high priority issues*: the default rule created with the project, all environments.
- Weekly report: a per-user setting (User Settings → Notifications → Weekly Reports), not part of the org.

## Firestore usage (Cloud Monitoring)

- `monitoring/firestore-usage-policy.json`: one policy, three conditions, each 80% of the Spark daily quota summed over the last 24 h: reads > 40k (of 50k), writes > 16k (of 20k), deletes > 16k (of 20k). The window is rolling, the quota resets at midnight Pacific time, so treat it as an early warning, not an exact count.
- Created in `flaner-v2` and `flaner-v2-dev`, each with an email notification channel "Flaner support mailbox". Alert policies work without billing; uptime checks do not.
- Recreate (needs `gcloud` signed in with access to the project):

```sh
gcloud monitoring channels list --project <project>   # beta component, or GET .../v3/projects/<project>/notificationChannels
gcloud monitoring policies create --project <project> \
  --policy-from-file=monitoring/firestore-usage-policy.json \
  --notification-channels=projects/<project>/notificationChannels/<id>
```

- To change a threshold, edit the JSON, then delete and recreate the policy in both projects (or edit it in Cloud Console → Monitoring → Alerting and copy the change back to the file).

## Uptime (GitHub Actions)

- `.github/workflows/uptime.yml` runs every 15 minutes and fails when `https://flaner.vercel.app/` or any PROD remote's `remoteEntry.js` does not answer 200 (two retries, 15 s timeout each).
- Why not Cloud Monitoring uptime checks: they need billing on the project. Sentry's free plan has a single uptime monitor. The repo is public, so Actions minutes are free.
- On failure the workflow emails the Flaner mailbox (`ALERT_EMAIL` in the workflow) the list of URLs that are down, through Gmail SMTP (`curl smtps://smtp.gmail.com:465`). It sends from the Gmail account in repo secret `UPTIME_SMTP_USER`, with that account's app password in `UPTIME_SMTP_PASSWORD` (needs 2-step verification; the Flaner mailbox itself cannot create app passwords). The sender is a secret so no personal address lands in this public repo. Without the secrets the run only warns. Test: *Run workflow* with **test_email** ticked sends the email even when everything is up.
- GitHub also emails a failed scheduled run to whoever last changed the `cron` line.
- After each release to `master`, run the workflow by hand (Actions → *Uptime* → *Run workflow*) and check it is green. Schedules run only from the default branch (`master`), may start a few minutes late, and GitHub disables them after 60 days without repo activity.
- A new remote needs its URL added to the list in the workflow.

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
