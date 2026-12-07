# Research: stable, scalable E2E speed-up options (#315)

Part of wayfinder map #312. Question: what stable, scalable options exist to shorten the Playwright E2E jobs (and shared CI setup) in this repo, according to primary sources?

Snapshot: `origin/develop` at `fbfeff1` (2026-12-07). Versions: `@playwright/test` ^1.63, `vite` ^8.0.13, `@module-federation/vite` 1.23.5 (installed), `firebase-tools` ^15.34.

## 1. Current setup (what the options act on)

- `e2e/playwright.config.ts`: `fullyParallel: true`, `retries: 2` and `workers: 2` in CI, `html` + `list` reporters, a `setup` project (`e2e/support/remotes.setup.ts`, polls `remoteEntry.js` on ports 4201-4205) that every project depends on. Two `webServer` entries started together: Firebase Auth + Firestore emulators and `npm run dev` (`nx run-many -t serve`, i.e. six Vite dev servers: core + five MFEs).
- `.github/workflows/ci.yml`: `e2e-plan` runs `scripts/e2e-affected.mjs` and outputs a JSON array of Playwright project names; `e2e` is a matrix with one runner per project (`--project=<name>`); `e2e-result` is the stable required check. Per job: checkout, `.github/actions/setup` (node_modules cache, `npm ci` only on a miss), `setup-java` (Temurin 21, no `cache` input), `actions/cache` for `~/.cache/ms-playwright` keyed on `package-lock.json`, `npx playwright install chromium`, then `playwright test`. HTML report uploaded only on failure.
- Tests already isolate by data: every test creates its own Auth user and seeds Firestore through the emulator REST API (`e2e/support/helpers/emulator.ts`, `Authorization: Bearer owner`), then signs in through the real login form (`e2e/support/helpers/auth.ts`). No `storageState` is used.
- Planning: 29 tests in 15 files. Most `budget-*` tests run budget onboarding in the UI, which runs 600,000 PBKDF2 rounds in the browser (`test.slow()` in those specs). Community: 16 tests in 4 files.

## 2. Where the time goes (CI logs)

Step timings from `gh api .../actions/runs/<id>/jobs` and the `list` reporter output in the job logs:

| Run | Job | Non-test steps | `playwright test` step | of which: web servers up | `setup` project | tests (Playwright total) |
|---|---|---|---|---|---|---|
| 47922014939 | E2E (planning) | ~17 s | 183 s | 16 s | 8.7 s | 3.0 min |
| 47924822324 | E2E (planning) | ~23 s | 287 s | 32 s | 11.5 s | 4.8 min |
| 47922014939 | E2E (community) | ~15 s | 119 s | ~19 s | 10.4 s | 2.0 min |

Observations:
- Job setup outside the test step (checkout, node_modules cache, Java, Playwright browser cache + install) is 15-25 s. With a Playwright cache hit, `playwright install chromium` takes 0-1 s (8 s on the older runs without a hit).
- The same planning suite took 3.0 min in one run and 4.8 min in another; every test was 1.5-1.7x slower in the slow run. That points at CPU contention on the runner, not at a specific test.
- The first two planning tests on each worker take 25-43 s, against 10-15 s for comparable later tests: a cold-start penalty of roughly 15-25 s per worker (on-demand Vite transforms of the host and remote, plus background work described in 4.2).
- In the slow run, the log shows the MF type plugin working during the first tests (`[ Module Federation DTS ] Failed to download types archive from "http://localhost:4204/@mf-types.zip"`, 21:38:24-21:38:27, while the first tests were running).
- Sum of planning test durations in run 47922014939 is about 304 s; with 2 workers that is about 152 s of wall clock, so the test phase is dominated by the tests themselves, and setup outside `playwright test` is under 15% of the job.

## 3. Options

Ranked by expected value for the critical path (E2E planning).

### 3.1 Shard the slow projects across runners (Playwright `--shard`)

Sources:
- Playwright, [Sharding](https://playwright.dev/docs/test-sharding): `--shard=x/y` splits the suite; with `fullyParallel: true`, "Tests are split at the individual test level, leading to more balanced shard execution." Blob reports plus `npx playwright merge-reports` produce one HTML report; the page shows a GitHub Actions matrix (`shardIndex` / `shardTotal`).
- Playwright, [Continuous Integration](https://playwright.dev/docs/ci): "We recommend setting workers to "1" in CI environments to prioritize stability and reproducibility. [...] For wider parallelization, consider sharding - distributing tests across multiple CI jobs."
- Project dependencies (`setup`) run in every shard ([community note](https://dev.to/vitalets/authentication-in-playwright-you-might-not-need-project-dependencies-2e02); not stated on the official sharding page). Here that is required anyway, because each shard has its own web servers to wait for.

Fit here: `fullyParallel: true` is already set, so planning (29 tests) splits at test level. `e2e-plan` would output matrix entries such as `{ "project": "planning", "shard": "1/2" }` (shard counts per project in `scripts/e2e-affected.mjs`, e.g. planning 2, others 1); the `e2e` job passes `--project=... --shard=...`; `e2e-result` stays the single required check. A merged report is optional: uploading each shard's HTML report on failure under a unique name (`playwright-report-planning-1`) keeps today's behaviour with no merge job.

Expected effect: the test phase of planning halves (about 150 s to 75-90 s, since the cold-start penalty repeats per shard), while setup and server start (about 45-65 s) repeat on each runner. E2E (planning) median about 4.3 min to about 2.5-3 min, which takes it off the critical path. Community could use 2 shards too (about 40-50 s), but it is not on the critical path today.

Stability: no new shared state (each shard has its own emulators and servers); same specs and retries. Scales by changing one number per project as suites grow. Cost: one more runner per sharded project (free on a public repo).

Effort: small to medium (`scripts/e2e-affected.mjs` output shape, matrix in `ci.yml`, artifact names).

### 3.2 Turn off the Module Federation type plugin (`dts`) for E2E dev servers

Sources:
- Module Federation, [dts](https://module-federation.io/configure/dts.html): `dts` defaults to `true`; producers generate a `@mf-types.zip`, consumers "automatically pull the type file of `remotes`".
- Module Federation, [dev](https://module-federation.io/configure/dev.html): type hot reload (`disableHotTypesReload`) is on by default.
- `@module-federation/vite` 1.23.5 source (`node_modules/@module-federation/vite/lib/pluginDts-*.js`): `if (options.dts === false) return [];`. Otherwise, the `module-federation-dts-dev` plugin (`apply: "serve"`) starts a `DevWorker` in `configureServer` for each dev server, with `generateTypes: { compileInChildProcess: true }`. It runs a TypeScript compile of the exposed modules, consumes remote type archives, and re-runs on every watcher change.
- This repo already hit a CPU problem from the same plugin: `packages/core/vite.config.ts` ignores `**/@mf-types/**` in the watcher because the extracted types "pegs the CPU and slows every request (#219)".

Fit here: six dev servers each start a type-generation child process while the first tests run, on a 4-vCPU runner that also runs two JVM emulators and two Chromium workers. The types are not used at runtime (E2E never needs them). Gate it on an env var that only the Playwright `webServer` sets (for example `dts: process.env.E2E ? false : undefined` in the shared federation config), so local `npm run dev` / `dev:emulators` keep type hints. Check that `sharedOptimizeDeps.include` (the dynamic type-hints runtime plugin) does not error when the plugin is off; with `dts: false` the plugin that injects it is not registered.

Expected effect: unmeasured. It removes CPU work during the cold-start window (the 15-25 s per-worker penalty and the 3.0 vs 4.8 min spread), so it helps every E2E project and makes timings more even. Plausibly 10-40 s per job and a smaller p90. Must be measured on the implementation PR.

Stability: positive (less CPU contention, fewer background downloads that log errors). Risk: low. Only E2E dev servers change.

Effort: small (one shared config line plus the env var in `playwright.config.ts`).

### 3.3 Warm up the Vite dev servers (`server.warmup`)

Sources: Vite, [Performance](https://vite.dev/guide/performance): "The Vite dev server only transforms files as requested by the browser"; `server.warmup.clientFiles` lets you "warm up files that you know are frequently used", with the caution "you should only warm up files that are frequently used to not overload the Vite dev server on startup."

Fit here: the first tests on each worker pay for on-demand transforms of the host shell and the remote's route modules. Warming `core`'s entry and each MFE's `App.tsx` / `routes.tsx` moves that work before the first test. The `setup` project waits only for `remoteEntry.js`, so the warm-up overlaps with it, but it is not guaranteed to finish before tests start.

Expected effect: up to the cold-start penalty (about 15-25 s per worker, less once 3.2 removes CPU contention); likely 10-20 s. Below the map's 30 s bar on its own.

Stability: low risk, but it adds CPU work at startup, the same window 3.2 frees up. Do it after 3.2 and only if measurements still show a large cold-start penalty. It also affects local dev start unless gated.

Effort: small.

### 3.4 Faster per-test setup (auth state, seeding, emulator import)

Sources:
- Playwright, [Authentication](https://playwright.dev/docs/auth): authenticate in a setup project and reuse `storageState`, or once per worker; when tests change server-side state, "tests must use different accounts".
- Playwright, [BrowserContext.storageState](https://playwright.dev/docs/api/class-browsercontext#browser-context-storage-state): the `indexedDB` option (added in v1.51): "If your application uses IndexedDB to store authentication tokens, like Firebase Authentication, enable this."
- Firebase, [Install, configure and integrate Local Emulator Suite](https://firebase.google.com/docs/emulator-suite/install_and_configure): `--import` loads saved data and "Any data currently in emulator memory will be overwritten"; Firebase, [Connect to the Firestore emulator](https://firebase.google.com/docs/emulator-suite/connect_firestore): `DELETE .../emulator/v1/projects/<id>/databases/(default)/documents` flushes data.

Fit here:
- Seeding through the emulator REST API is already done (`emulator.ts`); nothing to gain.
- Shared `storageState` (one account per suite or per worker) conflicts with the suite's isolation model (a fresh user per test, many tests write user data). Adopting it would mean redesigning the tests and their data isolation. Not worth it.
- Per-test programmatic sign-in (build a `storageState` with `indexedDB` for each new user instead of filling the login form) would need Firebase Auth's internal IndexedDB record format, which is not a public contract, or one extra browser sign-in per user anyway. Saving: the form sign-in is a few seconds per test, about 15-40 s of planning wall clock across 2 workers. Medium risk (breaks silently on a Firebase SDK upgrade). Not recommended now.
- Emulator `--import`: tests create unique data per test and never share a baseline, so an import adds startup time without removing any per-test work. Reject.
- Not covered by the sources but visible in the specs: most planning `budget-*` tests run budget onboarding in the UI (600,000 PBKDF2 rounds plus several screens) only to reach the screen under test. Seeding an already-onboarded budget through REST would need the app's key wrapping replicated in the seed helper, and the specs still unlock in the browser. This is the largest per-test setup cost in planning. Size it from the per-test breakdown (sibling research) before deciding.

Effort: medium to large for any of these. Expected value is low next to 3.1 and 3.2.

### 3.5 More workers per runner (`workers: 2` to 3 or 4)

Sources: GitHub, [GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners): public repos get 4 CPUs and 16 GB RAM on standard Linux runners (private: 2 CPUs, 8 GB). Playwright, [CI](https://playwright.dev/docs/ci): recommends `workers: 1` in CI "to prioritize stability and reproducibility" and points to sharding for more parallelism.

Fit here: the 4 vCPUs already host six Vite dev servers, two emulator JVMs and two Chromium workers. The 3.0 vs 4.8 min spread on identical suites shows the runner is already CPU-bound. More workers on the same runner add contention (longer per-test times, more timeouts and retries) instead of capacity. This is the brute-force option the map rules out.

Recommendation: reject. Revisit only if 3.2 shows the runner has spare CPU, and then compare against one more shard, which adds a whole runner.

### 3.6 Serve built bundles (`vite build` + `vite preview`) instead of dev servers

Sources: Vite, [CLI](https://vite.dev/guide/cli#vite-preview): `vite preview` serves the production build locally ("Do not use this as a production server"). Vite, [Performance](https://vite.dev/guide/performance): the dev server transforms on demand. `@module-federation/vite` [README](https://github.com/module-federation/vite) does not document dev versus preview differences for remotes. Every app already has a `preview` port in its `vite.config.ts`.

Fit here: a build removes the cold-start transform penalty and the dev-only plugins (type worker, HMR). But it costs a build of all six apps on each runner. In `deploy-vercel.yml` run 47925887798, the `vercel build` step took 23-51 s per app on separate runners (about 200 s in total, including Vercel CLI overhead). On one 4-vCPU runner, that is likely 60-120 s, more than today's server start plus cold-start penalty (about 45-70 s). Nx cache does not help much, because the affected apps are exactly the ones rebuilt. `VITE_*` emulator settings would have to be baked in at build time. Local E2E would also diverge from CI, or switch to builds too.

Recommendation: reject for now. Reconsider only as a separate job that builds once and shares `dist/` artifacts with all E2E shards; that only pays off with many shards.

### 3.7 Setup caching (JDK, emulator JARs, Playwright browsers)

Sources:
- `actions/setup-java` [README](https://github.com/actions/setup-java): the `cache` input is for `maven`, `gradle` or `sbt` dependencies; "GitHub-hosted runners primarily pre-cache Eclipse Temurin JDKs". The step takes 0-1 s here. Nothing to gain.
- Firebase, [Install and configure](https://firebase.google.com/docs/emulator-suite/install_and_configure): `emulators:start` downloads to `~/.cache/firebase/emulators/`; "You may want to add this path to your CI cache configuration to avoid repeated downloads." The download time is not visible in the job logs (Playwright does not print the web server's stdout), so the saving is unmeasured. It is likely a few seconds, and it also removes a network dependency on Google's download host.
- Playwright, [CI](https://playwright.dev/docs/ci): "Caching browser binaries is not recommended, since the amount of time it takes to restore the cache is comparable to the time it takes to download the binaries." Measured here: cache restore 0-5 s plus install 0-1 s on a hit, against an 8 s install without a hit. The current cache works; `playwright install` on a hit is already a no-op, so skipping the step saves nothing.

Recommendation: optionally add the emulator JAR cache (trivial, below the 30 s bar). Leave the rest as is.

## 4. Summary

| # | Option | Expected effect (planning job) | Stability | Effort | Verdict |
|---|---|---|---|---|---|
| 3.1 | Shard planning (and later community) across runners | about -1.5 min median (4.3 to about 2.5-3 min) | neutral, isolated runners | small-medium | adopt |
| 3.2 | `dts: false` for E2E dev servers | unmeasured, plausibly -10 to -40 s on every E2E job, smaller p90 | positive | small | adopt, measure on PR |
| 3.3 | `server.warmup` | -10 to -20 s | low risk, more startup CPU | small | only after 3.2, if the cold-start penalty remains |
| 3.4 | Programmatic auth / seeded budget onboarding | -15 to -40 s (auth); onboarding seed unknown | medium (Firebase internals, crypto replication) | medium-large | defer; size onboarding cost first |
| 3.5 | More workers per runner | uncertain, likely negative | negative (runner already CPU-bound) | trivial | reject |
| 3.6 | Built bundles + `vite preview` | likely slower (builds cost more than dev cold start) | mixed | medium | reject for now |
| 3.7 | Caching (emulator JARs; JDK and browsers already fine) | a few seconds | neutral | trivial | optional |
