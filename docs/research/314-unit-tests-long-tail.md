# Research: what drives the Unit tests job long tail (#314)

Part of wayfinder map #312. Question: what drives the long tail of the CI **Unit tests** job (median 2.7 min, p90 5.3 min)? Causes ranked by time, each with evidence.

Snapshot: `origin/develop` at `fbfeff1` (2026-12-07). Versions: `nx` 23.3.1, `vitest` 4.1.12. Runner: `ubuntu-latest` (4 vCPU).

Data: the 50 most recently merged PRs (#213-#311, 2026-11-26 to 2026-12-07). For each, the latest `pull_request` run of workflow "CI" on the PR's head commit, job "Unit tests": `gh api repos/Marcin-Migdal/Flaner/actions/runs?head_sha=<sha>`, `.../actions/runs/<id>/jobs`, `.../actions/jobs/<id>/logs`. Per-task finish times come from the `✔ nx run <task>` lines in the log, and "Cache", "Critical path" and "Recoverable time" from the Nx run summary printed at the end of `nx affected`. Local timings: `npx vitest run --project <pkg> --reporter=json` on a 28-thread Windows machine, and `--maxWorkers=3` to mimic the runner. Measurement scripts were ad hoc and are not committed.

## 1. How the job runs (config)

- `.github/workflows/ci.yml`, matrix row "Unit tests": checkout (`fetch-depth: 0`), `.github/actions/setup` (setup-node + `node_modules` from `actions/cache`, `npm ci` only on a miss), `actions/cache` of `.nx/cache` + `.nx/workspace-data/*.db` with key `nx-test-${{ github.sha }}` and restore key `nx-test-`, then `npx nx affected -t test --base=$BASE --head=HEAD` with `NX_DAEMON=false`.
- No `--parallel` flag and no `parallel` in `nx.json`, so Nx runs at most **3 tasks at once**: `node_modules/nx/dist/src/tasks-runner/task-orchestrator.js:1742` sets `options['parallel'] = Number(options['maxParallel'] || 3)` when parallel is unset.
- The `test` target is inferred by `@nx/vitest` (`nx.json` plugins, `testMode: "watch"`): command `vitest`, `cwd` = package, `cache: true`, inputs `default`, `^default`, `vitest.setup.ts`, env `CI`, and `dependentTasksOutputFiles: **/*.js` (from `npx nx show project planning --json`). On CI `vitest` runs once (non-watch).
- `nx.json` `targetDefaults.test.dependsOn: ["^build"]`.
- `vitest.base.ts`: `environment: "jsdom"` for every spec, `pool: "threads"`, `testTimeout: 15000`, no `maxWorkers`, no `isolate` override (default `true`: a fresh environment and module graph per spec file). Vitest's default worker count in run mode is `availableParallelism - 1` (`node_modules/vitest/dist/chunks/cli-api.B0Pz1_R7.js:3835-3837`), i.e. **3 threads per Vitest process** on the 4-vCPU runner.
- `vitest.setup.ts`: imports `@testing-library/jest-dom/vitest`, polyfills `matchMedia`, `ResizeObserver`, `reportError`, `afterEach` cleanup. Cheap (see 2.1).
- Spec files (excluding `*.emu.spec.*`): planning 153 (56 of them `.ts`), ui-components 56, community 53, tools 53, core 23, shared 20, settings 7, shopping 3.

## 2. Job time distribution (50 runs)

The job is not one distribution but three groups, set by what `nx affected` selects:

| Group | Runs | Median | p90 | Range |
|---|---|---|---|---|
| No project affected | 17 | 20 s | 34 s | 18-109 s |
| Affected, all tasks from Nx cache | 3 | 26 s | - | 24-26 s |
| Only `planning` affected (cache miss) | 14 | 175 s | 237 s | 142-238 s |
| 3-8 projects affected (cache miss) | 16 | 306 s | 410 s | 256-430 s |
| **All** | 50 | **163 s** | **321 s** | 18-430 s |

The p90 sits entirely inside the multi-project group. Every run that executed tests (30 of 30) finished with `planning:test` as the last task, and Nx reported the critical path as 2 tasks (`core:build` → `planning:test`).

Setup outside `nx affected` (checkout, node, `node_modules` and Nx caches): median 16 s. `node_modules` cache hit in 49 of 50 runs (the miss, #311, cost 104 s with `npm ci`). Every run passed on attempt 1, so retries and timeouts add nothing.

## 3. Causes, ranked by time

### 3.1 The `planning` Vitest suite itself: ~150 s, on the critical path of every run that tests anything

- Runs where only `planning` is affected: `planning:test` takes 118-209 s, median **150 s** (finish time minus `core:build` finish time). This alone sets the job time for 14 of 50 PRs.
- Local reproduction with the runner's worker count (`npx vitest run --project planning --maxWorkers=3`): **145.5 s**, 153 files, 1,011 tests. Vitest's summary splits the summed worker time as: `import 191.1 s, environment 111.2 s, tests 88.4 s, setup 26.9 s, transform 4.4 s`. So about **79 %** of planning's worker time is per-file overhead (module import 45 %, jsdom environment 26 %, setup file 6 %) and only about **21 %** is test bodies. With all 28 threads locally: 72 s, `environment 748 s, import 765 s, tests 134 s` summed, the same picture.
- Per-file overhead is paid 153 times because `isolate` is on (default) and `environment: "jsdom"` applies to every file, including the 56 planning `.ts` specs (utils, endpoints, schemas) that need no DOM.
- Slowest planning files by test time (local, all threads): `BudgetTransactionsView.spec.tsx` 12.9 s, `CustomDateSlotsPopover.spec.tsx` 8.9 s, `BudgetAccountsSection.spec.tsx` 8.2 s, `ActivityFeed.spec.tsx` 7.1 s, `BudgetCategoriesSection.spec.tsx` 5.3 s, `BudgetPlannerView.spec.tsx` 5.0 s, `SplitsView.spec.tsx` 4.9 s, `ExpenseModal.spec.tsx` 4.7 s, `EventModal.spec.tsx` 4.7 s, `BudgetSecuritySection.spec.tsx` 4.7 s. Top 10 = 47 % of planning's test-body time, but test bodies are only ~21 % of the suite, so speeding up single slow files caps out at roughly 10 % of planning's time.
- For comparison (local, all threads): community 23 s, tools 29 s (one outlier: `TemplateFormModal.spec.tsx` 11.9 s), core 15 s. On the runner under load, `core:test` takes about 61 s (median).

### 3.2 Fan-out with Nx `parallel: 3` on a 4-vCPU runner: about +130 s on multi-project runs

- Multi-project runs: median 306 s vs 175 s for planning-only runs, **+131 s**.
- **Queueing:** Nx starts tasks in its own order and only 3 at a time, so `planning:test` (the longest task) often starts after shorter tasks free a slot. Nx's own summary reports "Recoverable time" (time lost to the parallelism limit) of median **88 s**, max 132 s (#298: run 6m 50s, critical path 4m 38s, recoverable 2m 12s, "Increase parallelism to recover up to 2m 12s").
- **CPU contention:** 3 concurrent Nx tasks × 3 Vitest threads each = up to 9 busy threads on 4 vCPU. The critical path (`core:build` + `planning:test`) has a median of 197 s in these runs, so `planning:test` takes about 179 s under load vs 150 s alone, **about +30 s**.
- What triggers the fan-out (16 of 50 PRs): changes to `packages/shared` (#221, #254, #292-#300, #310), root files that touch every project (`package-lock.json` / `package.json` #309 #242 #257, `nx.json` #244, `vite.federation.ts` #218), every app package at once (#308), `ui-components` (#216), and `core` only (#222, see 3.3). Most of these are genuine: `shared` and root config really do affect every package.

### 3.3 The `ui-components` → `core` project-graph edge: ~10 s on every run, plus a full fan-out on core-only PRs

- `npx nx graph` shows `@flaner/ui-components -> core (static)`. The only source is the Storybook setup: `packages/ui-components/.storybook/i18n.ts` imports `../../core/public/locales/{en,pl}/ui.json`. Nothing in `ui-components/src` imports `core`.
- Effect 1: `test` depends on `^build`. `ui-components` has no `build` target, so Nx looks through it to its dependencies and finds `core:build`. Every run that tests anything (33 of 33, cached ones included) runs `core:build` first; it finishes a median of 13 s after `nx affected` starts (about 4 s of that is project-graph creation with the daemon off), max 27 s. It sits on the critical path every time.
- Effect 2: any change in `packages/core` makes `ui-components` affected, and through it every MFE. #222 changed only `packages/core/vite.config.ts` and ran 6 projects (283 s job); without the edge only `core:test` would run (about 70 s under no load). It is the only core-only PR of the 50; the other core-touching PRs also changed `shared`, root config or the MFEs themselves, so they would fan out anyway.
- `core` itself also depends on `ui-components`, so the graph has a cycle `core` ↔ `ui-components`.

### 3.4 Nx cache: hits only on re-pushes to the same PR (no effect on the long tail)

- The Nx cache was restored in 10 of 50 runs, and in exactly the 10 runs whose branch had an earlier CI run of the same PR; it was never restored on a PR's first run (0 of 40). Restored caches gave task hits in 4 runs and made the job fast in 3 (#308, #236, #234: 24-26 s).
- Cause: GitHub Actions caches are scoped by ref. A `pull_request` run can restore caches created on its own PR ref or on the base branch, not on other PRs' refs ([GitHub docs: Restrictions for accessing a cache](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching#restrictions-for-accessing-a-cache)). CI runs only on `pull_request`, so nothing is ever saved on `develop` for PRs to share. #257 and #260 (head branch `develop`) had earlier CI runs from other PRs and still missed, consistent with this.
- Even a `develop`-scoped cache would rarely hit: `nx affected` only selects projects whose inputs changed, and the test hash includes the same inputs (`default`, `^default`), so an affected task's hash differs from the one on `develop` by construction. The cache only helps re-runs and re-pushes that leave a project's inputs unchanged.

### 3.5 Minor or no effect

- Setup: median 16 s, stable; `node_modules` cache hit 49/50.
- `testTimeout: 15000`: no failures or retries in the 50 runs, so no time spent waiting for timeouts.
- `vitest.setup.ts`: "setup" is 6 % of planning's worker time (26.9 s summed over 3 workers, about 9 s of wall time), most of it importing `@testing-library/jest-dom`.
- `NX_DAEMON=false`: project graph built in about 4 s per run (time between the `nx affected` step start and the "Running target test" line).

## 4. Summary for the map

| Rank | Cause | Time | Runs affected |
|---|---|---|---|
| 1 | `planning` Vitest suite (153 jsdom files; ~79 % of worker time is per-file import + environment) | ~150 s alone, ~179 s under load | 30 of 50 (every run that tests) |
| 2 | Fan-out with Nx `parallel: 3` on 4 vCPU: planning queued + CPU contention | +~130 s (88 s queueing median, ~30 s contention) | 16 of 50 |
| 3 | `ui-components` → `core` graph edge (Storybook i18n import) | ~10 s `core:build` on every run; full fan-out on core-only PRs (#222: ~283 s instead of ~85 s) | 33 of 50 / 1 of 50 |
| 4 | Nx cache scoped to the PR ref | No effect on first runs; saves only on re-pushes | 3 of 50 helped |
| 5 | Setup, `testTimeout`, `vitest.setup.ts`, daemon off | ≤ 16 s, stable | - |

Levers this points at (not decisions; for the map to route): run `planning:test` on its own runner or start it first / raise Nx parallelism, cut per-file overhead in planning (`environment: "node"` for `.ts` specs, Vitest `isolate: false`, or sharding planning with `vitest --shard`), and drop the `ui-components` → `core` edge (e.g. move the Storybook locale import or mark the dependency as implicit-excluded).
