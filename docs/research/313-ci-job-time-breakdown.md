# Research #313: setup vs tests time per CI job

Research ticket for wayfinder map #312. Question: where does the wall-clock time of each CI job go, setup versus the tests themselves?

## Method and sources

- **Sample:** the last 50 merged PRs with number ≤ 310 (#212–#310, merged 2026-11-26 → 2026-12-07). For each PR, the latest `pull_request` run of workflow **CI** on the PR's final head SHA (`GET /repos/Marcin-Migdal/Flaner/actions/runs?head_sha=<sha>&event=pull_request`). No run in the sample was re-attempted (`run_attempt` = 1 everywhere).
- **Step timings:** `GET /actions/runs/<id>/jobs` → `steps[].started_at / completed_at` (GitHub reports them to the whole second, so short steps show as 0–1 s). Job time = `started_at` → `completed_at` (queue excluded). Skipped and cancelled jobs are left out.
- **Inside the Playwright step and the Nx step:** job logs (`GET /actions/jobs/<id>/logs`) for every E2E and Unit tests job (275 logs). Playwright's `list` reporter prints each test with its duration; Nx prints a completion line per task plus a run summary (`Run duration`, `Cache`, `Critical path`).
- **Cache state:** `GET /repos/Marcin-Migdal/Flaner/actions/caches` and `/actions/cache/usage` (read on 2026-12-08).
- **Config read:** `.github/workflows/ci.yml`, `.github/actions/setup/action.yml`, `e2e/playwright.config.ts`, `e2e/support/remotes.setup.ts`, `nx.json` (all at `origin/develop`).
- All numbers are seconds; "median | p90 | max" unless stated. Links to every run used are at the end.

## Answer in short

- **E2E (planning)** (median 258 s) is the last job to finish in 28 of 50 runs. About **70 s of it is not tests**: ~22 s of job setup, ~24 s webServer boot (emulators + `npm run dev`), ~12.5 s waiting for the MFE remotes (`setup` project), ~3 s post steps. The tests themselves take a median 188 s wall-clock on 2 workers (365 worker-seconds).
- **E2E (community)** (median 149 s): ~63 s setup (42 %), 86 s tests.
- Every E2E job pays the same fixed ~60 s before/after its tests, plus it starts only after **E2E plan** (median 20 s job; E2E jobs start a median 24 s after the run starts).
- **Unit tests** is bimodal and has almost no setup (~14 s). The time is `nx affected -t test` itself, and the long pole is **`planning:test`**: it is the last task in 32 of the 33 runs that ran tests and takes 126–223 s when it runs alone. Full 8-project runs (13 of 50) take a median 296 s / p90 387 s: Nx's critical path there (`core:build` → `planning:test`) is 2 m 41 s – 4 m 38 s, so `planning:test` itself runs ~1 min slower while it shares the 4-vCPU runner with the other test tasks; Nx reports 21–35 % "recoverable time" on those runs. The Nx cache almost never hits (only re-pushes to the same PR).
- **Retries are negligible:** 2 flaky retries in 50 PRs (one in planning, one in core), costing 14.7 s and 20.2 s.
- **The Playwright browser cache misses 75 % of the time** (167 of 225 E2E jobs), because it is only ever saved on PR refs; a miss costs only ~9 s more than a hit, but its 28 copies (≈ 8.2 GB) fill the repository's 10 GB Actions cache quota.

## Job totals

| Job | runs | job total (median \| p90 \| max) | queue median |
|---|---|---|---|
| Unit tests | 50 | 163 \| 319 \| 430 | 2 |
| E2E (planning) | 39 | 258 \| 298 \| 319 | 2 |
| E2E (community) | 28 | 149 \| 184 \| 190 | 2 |
| E2E (core) | 38 | 115 \| 134 \| 166 | 2 |
| E2E (tools) | 28 | 98 \| 122 \| 134 | 2 |
| E2E (settings) | 27 | 94 \| 107 \| 113 | 2 |
| E2E (mobile) | 38 | 92 \| 109 \| 111 | 2 |
| E2E (shopping) | 27 | 86 \| 98 \| 129 | 2 |
| Firestore rules tests | 50 | 106 \| 135 \| 154 | 2 |
| Typecheck, lint | 50 | 40 \| 77 \| 115 | 2 |
| Bundle size | 33 | 39 \| 65 \| 77 | 2 |
| E2E plan | 50 | 20 \| 24 \| 31 | 2 |
| E2E (affected) | 50 | 3 \| 4 \| 5 | 2 |

CI run wall-clock (first job created → last job completed): median 282 s, p90 338 s, max 432 s (#298). The job that finished last: E2E (planning) 28, Unit tests 11, Firestore rules tests 11.

Queue time is not a factor (median 2 s; rare outliers up to 92 s on E2E matrix jobs).

## Step breakdown: the three focus jobs

### E2E (planning), 39 runs

| Phase | median | p90 | max |
|---|---|---|---|
| Set up job | 1 | 2 | 3 |
| checkout | 1 | 2 | 5 |
| `./.github/actions/setup` (setup-node + node_modules cache) | 11 | 13 | 39 |
| `setup-java` | 0 | 1 | 2 |
| Playwright browser cache restore | 1 | 4 | 6 |
| `npx playwright install chromium` | 8 | 10 | 31 |
| **`npx playwright test` step** | **227** | **265** | **287** |
| ↳ webServer boot (step start → `Running N tests`) | 24 | 28 | 68 |
| ↳ `setup` project ("wait for MFE remotes") | 12.5 | 15 | 24 |
| ↳ tests (setup done → summary line) | 188 | 221 | 241 |
| post steps (cache save, cleanup) | 3 | 4 | 6 |
| **Job total** | **258** | **298** | **319** |

Not-tests share: ≈ 258 − 188 = 70 s (27 %).

### E2E (community), 28 runs

| Phase | median | p90 | max |
|---|---|---|---|
| Set up job | 2 | 2.3 | 4 |
| checkout | 1 | 3.3 | 6 |
| setup (node_modules) | 10 | 12 | 14 |
| setup-java | 0 | 1 | 1 |
| Playwright browser cache restore | 0.5 | 2.3 | 6 |
| `npx playwright install chromium` | 8 | 10 | 11 |
| **`npx playwright test` step** | **121** | **153** | **163** |
| ↳ webServer boot | 20 | 23 | 24 |
| ↳ `setup` project (remotes) | 13 | 17 | 18 |
| ↳ tests | 86 | 113 | 127 |
| post steps | 3 | 3 | 5 |
| **Job total** | **149** | **184** | **190** |

Not-tests share: ≈ 149 − 86 = 63 s (42 %).

### Unit tests, 50 runs

| Step | median | p90 | max |
|---|---|---|---|
| Set up job | 1 | 2 | 3 |
| checkout | 2 | 4 | 5 |
| setup (node_modules) | 10 | 13 | 20 |
| Nx cache restore (`nx-test-*`) | 0 | 1 | 1 |
| **`npx nx affected -t test`** | **146** | **297** | **414** |
| post steps | 1 | 2 | 2 |
| **Job total** | **163** | **319** | **430** |

Setup is ~14 s; everything else is the Nx step. What the Nx step ran (from the log's `Running target test for …` line and summary):

| Selection | runs | Nx step (median \| p90 \| max) |
|---|---|---|
| nothing affected | 17 | 3–7 s (job ≈ 20 s) |
| `planning` only (+ `core:build` dependency), uncached | 14 | 160 \| 215 \| 223 |
| `planning` only, Nx cache hit (re-push) | 2 | 8–9 |
| 3 or 6 projects | 3 | 265–295 |
| all 8 projects (+ `core:build`) | 13 | 296 \| 387 \| 414 |
| 7 projects, fully cached (#308 re-push) | 1 | 10 |

All runs that ran tests (30): job median 258 s, p90 336 s.

Task completion time from Nx start (uncached runs; Nx runs 3 tasks in parallel by default):

| Task | runs | median | p90 | max |
|---|---|---|---|---|
| `@flaner/shared:test` | 12 | 13 | 17 | 19 |
| `core:build` (dependency, `dependsOn: ["^build"]`) | 33 | 9 | 17 | 23 |
| `shopping:test` | 12 | 16 | 21 | 24 |
| `core:test` | 15 | 75 | 98 | 109 |
| `@flaner/ui-components:test` | 15 | 110 | 145 | 155 |
| `tools:test` | 16 | 111 | 143 | 160 |
| `settings:test` | 15 | 130 | 167 | 182 |
| `community:test` | 16 | 167 | 212 | 233 |
| **`planning:test`** | 30 | **239** | **313** | **410** |

`planning:test` is the last task to finish in 32 of 33 runs that ran tests. Alone (planning-only runs) the Nx step takes 126–223 s; in full runs `planning:test` ends at 237–410 s. Nx's own summary on full runs reports "Critical path 2m 41s – 4m 38s (2 tasks)" (= `core:build` → `planning:test`) and "Recoverable time" 49 s – 2 m 12 s (21–35 % of the run), with the recommendation to increase parallelism. Nx cache: hit only on re-pushes to the same PR (#308 7/8, #236 and #234 1/2, #242 2/9); the `nx-test-*` cache entries total ~1 MB because `actions/cache` saves per PR ref. Why the selection is what it is and Vitest-level detail are the subject of #314.

## Step breakdown: other jobs (shared improvements)

| Job | set up + checkout | setup (node_modules) | Java | PW cache + install | main step(s) | job total |
|---|---|---|---|---|---|---|
| E2E (core) | 3 | 11 | 0 | 8 | playwright 88 (boot 20, remotes 13.5, tests 55) | 115 |
| E2E (tools) | 2 | 10 | 0 | 8.5 | playwright 71.5 (boot 18, remotes 14, tests 41.5) | 98 |
| E2E (settings) | 3 | 11 | 0 | 9 | playwright 66 (boot 19.5, remotes 13, tests 31.5) | 94 |
| E2E (mobile) | 2 | 11 | 0 | 9 | playwright 63 (boot 20, remotes 14, tests 29) | 92 |
| E2E (shopping) | 2 | 11 | 0 | 8 | playwright 54 (boot 19, remotes 13, tests 20) | 86 |
| Firestore rules tests | 2 | 11 | 0 | – | `rules:check` 1, `tsc` 2, `test:rules` 33, `test:emulator` 52.5 | 106 |
| Typecheck, lint | 2 | 11 | – | – | `nx affected -t typecheck lint build-storybook` 20.5 (p90 59) | 40 |
| Bundle size | 2 | 11 | – | – | `nx affected -t bundle-size` 25 (p90 46) | 39 |
| E2E plan | 2 | 11 | – | – | `e2e-affected.mjs` 4 | 20 |

(medians, seconds)

Shared costs:

- **Fixed E2E overhead ≈ 60 s per job**, the same on every project: ~3 s set up + checkout, ~11 s node_modules, ~9 s browsers, ~20 s webServer boot, ~13 s remotes wait, ~3 s post. For shopping/mobile/settings it is about two thirds of the job.
- **E2E plan gate:** the E2E matrix starts only after `E2E plan` (median job 20 s, of which ~11 s is node_modules setup). E2E (planning)/(community) start a median 24 s (p90 31 s) after the run starts, so this adds ~24 s to the critical path of every run where planning is affected.
- **node_modules cache works:** 457 of 458 setup steps hit (median 11 s, of which ~5 s is extracting the 198 MB archive and ~4 s is `setup-node`); the single miss (`npm ci`) took 45 s. The `develop` copy is saved by `deploy-vercel.yml`, which runs on push to `develop` and uses the same composite action.
- **Playwright browser cache mostly misses:** hit 58 / miss 167 E2E jobs. On a hit: restore 3.5 s + install 1 s + save 0 s ≈ 4.5 s. On a miss: restore 0 s + install 9 s (p90 10, max 33) + save 3 s ≈ 12 s. So a miss costs ~7–8 s per job. The cause: `actions/cache` saves the key `playwright-<OS>-<package-lock hash>` only from `ci.yml`, which runs only on `pull_request`, so each entry is scoped to `refs/pull/<N>/merge` and never reaches `develop`; another PR cannot read it ([GitHub docs: dependency caching, access restrictions](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching)). Hits only happen on re-pushes to the same PR.
- **Cache quota pressure:** on 2026-12-08 the repo held 163 caches totalling 10.48 GB, over GitHub's default 10 GB per-repository limit, after which GitHub evicts least-recently-used entries (same docs, usage limits and eviction policy). Of that, **28 `playwright-*` entries are 8.2 GB** (one ~290 MB copy per PR), node_modules 1.4 GB (7 entries), setup-node npm cache 0.75 GB, all `nx-*` entries < 0.1 GB. The per-PR browser copies are what push the `develop` node_modules entry towards eviction.
- **Inside the webServer boot:** Playwright starts the two webServers in parallel and waits for `http://127.0.0.1:9099` (Auth emulator) and `http://localhost:4200` (host); their stdout is not in the log, so the 18–24 s cannot be split between emulators and Vite from logs alone. The `setup` project then polls the 5 remote `remoteEntry.js` URLs (`e2e/support/remotes.setup.ts`) for another ~13 s. During the run the dev servers log repeated `[ Module Federation DTS ] Failed to download types archive from "http://localhost:4204/@mf-types.zip"`, i.e. the MF type-generation plugin is active in the E2E dev servers.

## Inside the Playwright tests: planning and community

`playwright.config.ts`: `fullyParallel: true`, `workers: 2` in CI, `retries: 2` in CI.

### Planning

Sum of test durations per run: 365 | 431 | 472 worker-seconds for a tests phase of 188 | 221 | 241 s wall-clock, so the 2 workers are ~97 % busy. Median 26 tests per run (29 in the latest runs).

Per spec (sum of its tests' durations, passing first attempts):

| Spec | runs | median | p90 | max |
|---|---|---|---|---|
| budget-unlock.spec.ts | 39 | 43.2 | 49.1 | 71.5 |
| budget-import.spec.ts | 39 | 36.6 | 49.2 | 50.9 |
| budget-transactions.spec.ts | 39 | 36.4 | 39.8 | 46.0 |
| splits-currency-conversion.spec.ts | 39 | 35.8 | 39.7 | 43.9 |
| budget-accounts.spec.ts | 39 | 35.6 | 41.7 | 44.4 |
| budget-categories.spec.ts | 39 | 33.2 | 40.6 | 42.7 |
| budget-planner.spec.ts | 39 | 28.6 | 33.0 | 37.7 |
| planning.spec.ts | 39 | 26.1 | 28.2 | 32.5 |
| splits-settlements.spec.ts | 39 | 24.4 | 27.2 | 31.1 |
| budget-onboarding.spec.ts | 39 | 21.9 | 25.1 | 29.9 |
| budget-shared-account.spec.ts (new in #308+) | 5 | 20.9 | 26.8 | 27.8 |
| budget-import-template.spec.ts | 39 | 17.0 | 19.0 | 20.9 |
| budget-rules.spec.ts | 39 | 12.7 | 14.5 | 15.8 |
| event-lifecycle.spec.ts | 39 | 9.8 | 11.3 | 13.3 |
| event-votes.spec.ts | 39 | 7.9 | 9.0 | 10.6 |

Slowest tests (median over runs; a test whose line number changed is counted separately):

| Test | median | p90 | max |
|---|---|---|---|
| budget-accounts › accounts are listed main first, made main, hidden … and deleted | 35.6 | 41.7 | 44.4 |
| budget-categories › a category is added, reordered by keyboard, and a deleted subcategory moves … | 33.2 | 40.6 | 42.7 |
| budget-import › a row continuing a 3-month pattern is toggled Recurring? … | 27.0 | 30.3 | 31.4 |
| budget-unlock › a remembered device opens without a prompt until the budget is locked | 24.4 | 28.9 | 35.0 |
| budget-shared-account › the owner invites a friend, both categorize the same transaction … | 20.9 | 26.8 | 27.8 |
| budget-transactions › a row is edited in place, filtered by the Type filter and deleted | 20.2 | 24.0 | 25.9 |
| budget-import › a Millennium file is mapped, previewed, imported and listed … | 17.4 | 19.9 | 20.7 |
| budget-unlock › the recovery key unlocks and replaces a forgotten passphrase | 17.1 | 20.3 | 22.6 |
| budget-import-template › an unknown CSV is mapped, saved as a template and imported … | 17.0 | 19.0 | 20.9 |
| splits-settlements › a payment recorded by a third participant waits for the receiver's confirmation | 16.9 | 18.3 | 21.2 |

The two slowest tests (accounts ~36 s, categories ~33 s) are each a single test, so with `fullyParallel` they set a floor: a worker that picks one of them is busy for its whole duration.

### Community

Sum of test durations: 161 | 211 | 240 worker-seconds; tests phase 86 | 113 | 127 s wall-clock; 15 tests.

| Spec | runs | median | p90 | max |
|---|---|---|---|---|
| group-membership.spec.ts | 28 | 87.7 | 115 | 138 |
| community.spec.ts | 28 | 46.0 | 60.8 | 62.8 |
| stale-notifications.spec.ts | 28 | 21.8 | 28.5 | 33.9 |
| live-friend-profiles.spec.ts | 28 | 5.5 | 7.8 | 8.4 |

| Test | median | p90 | max |
|---|---|---|---|
| community › renders groups list view with search… | 18.8 | 25.3 | 27.3 |
| group-membership › owner creates a private group, invites a user and the invitee … | 18.8 | 24.7 | 25.8 |
| community › opens create group modal, fills … | 15.2 | 20.7 | 21.0 |
| group-membership › the inviter's "Invited" label clears live when the invite … | 14.7 | 19.6 | 23.4 |
| group-membership › user sends a join request to a public group that requires approval | 13.8 | 17.5 | 23.9 |
| group-membership › owner declines a join request … | 12.1 | 15.0 | 20.2 |
| group-membership › owner approves a join request … | 11.8 | 16.1 | 19.1 |
| group-membership › invitee rejects an invitation … | 11.1 | 14.5 | 18.7 |

`group-membership.spec.ts` is 55 % of community's test time (7 multi-user tests of 7–19 s each).

## Retries

| Job | runs with a retry | failed attempts | time lost |
|---|---|---|---|
| E2E (planning) | 1 / 39 (#299) | 1: `budget-planner.spec.ts:54` "an empty month starts with a limit prefilled from a recurring transaction" | 14.7 s |
| E2E (core) | 1 / 38 (#212) | 1: `core/notification-toasts.spec.ts:48` "a toast of another MFE opens that MFE's page" | 20.2 s |
| all other E2E projects | 0 | 0 | 0 |

Retries are not a meaningful time sink (≈ 35 s across 225 E2E jobs). Caveat: the sample is merged PRs' final runs only; failed runs that were pushed over are not included.

## Top time sinks (median seconds on the critical path)

1. **Planning E2E test execution:** 188 s (2 workers ~97 % busy; 365 worker-seconds of tests).
2. **`planning:test` unit tests:** 126–223 s alone, the last task in 32 of 33 Unit-tests runs; full 8-project runs 296 s median / 387 s p90, with `planning:test` slowed by CPU contention (critical path up to 4 m 38 s).
3. **Fixed per-E2E-job overhead:** ~60 s per job (webServer boot ~20–24 s, remotes wait ~13 s, node_modules ~11 s, browsers ~9 s, misc ~6 s).
4. **E2E plan gate:** ~24 s before any E2E job starts.
5. **Community E2E `group-membership.spec.ts`:** 88 s of worker time.

Not significant: retries (~35 s total in the sample), queue time (median 2 s), Java setup (0–1 s), Nx cache restore (0–1 s).

## Runs used

Latest CI `pull_request` run on each PR's final head SHA:

[#310](https://github.com/Marcin-Migdal/Flaner/actions/runs/47919949341) · [#309](https://github.com/Marcin-Migdal/Flaner/actions/runs/47922014939) · [#308](https://github.com/Marcin-Migdal/Flaner/actions/runs/47924822324) · [#304](https://github.com/Marcin-Migdal/Flaner/actions/runs/47903815046) · [#303](https://github.com/Marcin-Migdal/Flaner/actions/runs/47853153030) · [#302](https://github.com/Marcin-Migdal/Flaner/actions/runs/47842342724) · [#301](https://github.com/Marcin-Migdal/Flaner/actions/runs/47805771265) · [#300](https://github.com/Marcin-Migdal/Flaner/actions/runs/47802489573) · [#299](https://github.com/Marcin-Migdal/Flaner/actions/runs/47798050744) · [#298](https://github.com/Marcin-Migdal/Flaner/actions/runs/47794474258) · [#297](https://github.com/Marcin-Migdal/Flaner/actions/runs/47787589718) · [#296](https://github.com/Marcin-Migdal/Flaner/actions/runs/47714919435) · [#295](https://github.com/Marcin-Migdal/Flaner/actions/runs/47711666769) · [#294](https://github.com/Marcin-Migdal/Flaner/actions/runs/47709220704) · [#292](https://github.com/Marcin-Migdal/Flaner/actions/runs/47704034682) · [#291](https://github.com/Marcin-Migdal/Flaner/actions/runs/47685423225) · [#290](https://github.com/Marcin-Migdal/Flaner/actions/runs/47683163006) · [#275](https://github.com/Marcin-Migdal/Flaner/actions/runs/47680526322) · [#270](https://github.com/Marcin-Migdal/Flaner/actions/runs/47670129690) · [#269](https://github.com/Marcin-Migdal/Flaner/actions/runs/47661640787) · [#268](https://github.com/Marcin-Migdal/Flaner/actions/runs/47519465690) · [#266](https://github.com/Marcin-Migdal/Flaner/actions/runs/47506912376) · [#265](https://github.com/Marcin-Migdal/Flaner/actions/runs/47445456443) · [#263](https://github.com/Marcin-Migdal/Flaner/actions/runs/47437227246) · [#262](https://github.com/Marcin-Migdal/Flaner/actions/runs/47404017947) · [#261](https://github.com/Marcin-Migdal/Flaner/actions/runs/47402691433) · [#260](https://github.com/Marcin-Migdal/Flaner/actions/runs/47401859396) · [#259](https://github.com/Marcin-Migdal/Flaner/actions/runs/47400401446) · [#258](https://github.com/Marcin-Migdal/Flaner/actions/runs/47397996724) · [#257](https://github.com/Marcin-Migdal/Flaner/actions/runs/47396905466) · [#255](https://github.com/Marcin-Migdal/Flaner/actions/runs/47333915140) · [#254](https://github.com/Marcin-Migdal/Flaner/actions/runs/47314113851) · [#244](https://github.com/Marcin-Migdal/Flaner/actions/runs/47195054319) · [#242](https://github.com/Marcin-Migdal/Flaner/actions/runs/46990272798) · [#241](https://github.com/Marcin-Migdal/Flaner/actions/runs/46977295914) · [#240](https://github.com/Marcin-Migdal/Flaner/actions/runs/46752670378) · [#238](https://github.com/Marcin-Migdal/Flaner/actions/runs/46618030406) · [#237](https://github.com/Marcin-Migdal/Flaner/actions/runs/46613388921) · [#236](https://github.com/Marcin-Migdal/Flaner/actions/runs/46609467241) · [#234](https://github.com/Marcin-Migdal/Flaner/actions/runs/46320257407) · [#233](https://github.com/Marcin-Migdal/Flaner/actions/runs/46315192807) · [#227](https://github.com/Marcin-Migdal/Flaner/actions/runs/46013081390) · [#222](https://github.com/Marcin-Migdal/Flaner/actions/runs/45975562309) · [#221](https://github.com/Marcin-Migdal/Flaner/actions/runs/45913017171) · [#220](https://github.com/Marcin-Migdal/Flaner/actions/runs/45911267806) · [#218](https://github.com/Marcin-Migdal/Flaner/actions/runs/45889292008) · [#217](https://github.com/Marcin-Migdal/Flaner/actions/runs/45897823180) · [#216](https://github.com/Marcin-Migdal/Flaner/actions/runs/45901602713) · [#213](https://github.com/Marcin-Migdal/Flaner/actions/runs/45804375988) · [#212](https://github.com/Marcin-Migdal/Flaner/actions/runs/45803368316)