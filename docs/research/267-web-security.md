# Research #267: Front-end web security of Flaner

- Issue: #267 (related: #135 privacy research, #247 key pair decision, #250 / map #149)
- Date: 2026-12-07
- Background: ADR `docs/adr/0002-budget-data-encrypted-and-packed-per-month.md`, ADR `docs/adr/0003-shared-budget-accounts.md`, research #135 (`research/135-private-transaction-data`, section "Threat model"), research #245 (`research/245-budget-member-key-pair`)

## Question

What does the Budget's end-to-end encryption protect against in a browser app, and which free front-end measures (CSP first, then other headers, Module Federation, supply chain, Budget-specific UX) close the gaps that remain? Each measure is rated on what it stops, cost, effort and risk of breaking Google sign-in, Sentry, MFE loading or the service worker.

## Starting point (verified 2026-12-07)

Repo (`develop` at `c749d45`) and live responses (`curl -sI`):

| Fact | Source |
|---|---|
| Host sends only `Content-Security-Policy-Report-Only`. It allows `https://*.vercel.app` in `script-src`, `style-src`, `font-src`, `connect-src`. It has **no `report-uri` / `report-to`**, so violations only reach the browser console | `packages/core/vercel.json:16-17`; live header on `flaner.vercel.app` and `flaner-dev.vercel.app` |
| Host also sends `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` | `packages/core/vercel.json:19-30`; live |
| **HSTS is already sent by Vercel**: `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` on the host and on remotes, though no repo file sets it | live `curl -sI` of `flaner.vercel.app`, `flaner-dev.vercel.app`, `flaner-planning.vercel.app/remoteEntry.js`, `flaner-planning-dev.vercel.app/remoteEntry.js`; [Vercel: encryption](https://vercel.com/docs/encryption) (`.vercel.app` is HSTS-preloaded) |
| Remotes send only CORS headers (`Access-Control-Allow-Origin: *`): no CSP, no `nosniff` | `packages/{community,planning,settings,shopping,tools}/vercel.json`; live |
| Remotes are registered at runtime from build-time env vars. Live PROD: `https://flaner-<app>.vercel.app`; DEV: `https://flaner-<app>-dev.vercel.app` | `packages/core/src/mf.ts:8-10`, `packages/core/src/mfeRegistry/mfeRegistry.ts:24-28`; hosts found in the live bundles |
| Remote entries load as ESM through native `import(url)`. No `eval` / `new Function` unless `FEDERATION_ALLOW_NEW_FUNCTION` is defined. No integrity option | `node_modules/@module-federation/runtime-core/dist/utils/load.js:41` (v2.9.2) |
| Built `index.html` has no inline script: one module script plus `modulepreload` links, all same-origin | live `https://flaner.vercel.app/` |
| Google sign-in uses `signInWithPopup`. `authDomain` is `flaner-v2.firebaseapp.com` (PROD) / `flaner-v2-dev.firebaseapp.com` (DEV). The SDK loads `https://apis.google.com/js/api.js` and an iframe `https://<authDomain>/__/auth/iframe`, and calls `identitytoolkit.googleapis.com` and `securetoken.googleapis.com` | `packages/shared/src/context/AuthContext/AuthContext.tsx:122`, `packages/shared/src/firebase/firebase.ts:18`; `node_modules/@firebase/auth/dist/esm/index-4NFEPWkC.js:11182-11183,11314` |
| Sentry ingests at `o4512534402433024.ingest.de.sentry.io`. Replay runs on errors with `maskAllText: true` | live bundle; `packages/core/src/utils/initSentry/initSentry.ts:121` |
| The service worker caches `remoteEntry.js` NetworkFirst (1 day) and every `/assets/` file (host and remotes) StaleWhileRevalidate (30 days) | `packages/core/src/sw.ts:42-69` |
| Dev server sets `Cross-Origin-Opener-Policy: unsafe-none` to avoid the popup `window.closed` console error. No COOP in production | `packages/core/vite.config.ts:102-106` |
| GitHub: repo is public. Dependabot alerts off (API 404). Dependabot security updates, secret scanning and push protection are disabled. `allowed_actions: all`, `sha_pinning_required: false`, default token read-only. Rulesets protect `develop` / `master`. No environment has protection rules | `gh api repos/Marcin-Migdal/Flaner` (+ `/vulnerability-alerts`, `/actions/permissions`, `/rulesets`, `/environments`) |
| All workflows use GitHub-owned actions by major tag (`actions/checkout@v5`, `setup-node@v5`, `cache@v4`, …) | `.github/workflows/*.yml`, `.github/actions/setup/action.yml:7,11` |
| `VERCEL_TOKEN` is a job-level env var in the deploy job, so it is present during `npm ci` (cache miss) and every build step | `.github/workflows/deploy-vercel.yml:75,79-80`; `.github/actions/setup/action.yml:18-20` |
| `npm audit --package-lock-only`: 10 advisories in `dependencies` (2 critical, 1 high), about 49 in total. Mostly tooling (nx, firebase-tools, workbox-build). The only runtime "high" is `react-router`, an SSR-only DoS that does not apply to an SPA | local run, 2026-12-07 |

Budget key handling (relevant to the threat model):

- "Remember this device" stores a non-extractable copy of the user key in IndexedDB `flaner-budget` (`packages/planning/src/utils/budgetDevice/budgetDevice.ts:34-38`, `budgetCrypto.ts:60-61`).
- **But keys unwrapped at unlock are extractable.** `unwrapDataKey` passes `extractable: true` (`packages/planning/src/utils/budgetCrypto/budgetCrypto.ts:96-98`). It produces the in-memory user key after a passphrase or recovery-key unlock (`packages/planning/src/api/budget/endpoints.ts:407,421`) and every account key (`endpoints.ts:216-219`). Only the private key is unwrapped non-extractable (`budgetCrypto.ts:123`). So a script running during an unlocked session can `exportKey("raw")` the user key or the account keys and decrypt that data later, offline. Research #245 already noted the extractable unwrap; the issue text ("keys are non-extractable") holds only for the remembered copy.
- The "Remember this device" checkbox defaults to **on** (`packages/planning/src/components/BudgetUnlock/components/PassphraseUnlockForm/PassphraseUnlockForm.tsx:19`). Only "Lock budget" and "Reset budget" forget the key (`BudgetSecuritySection.tsx:44`, `useResetBudgetMutation.ts:21`). **Signing out does not** (`packages/core/src/components/ShellLayout/ShellLayout.tsx:316`).
- The unlocked budget lives in React state while the planning app is mounted. There is no idle auto-lock (`packages/planning/src/context/BudgetContext/BudgetContext.tsx:12-18`).

## Threat model

In plain words: the Budget's encryption keeps bank data unreadable to anyone who sees only the **database**. It does not protect against anyone who can run **JavaScript on the Flaner origin**, because that code holds the key while the budget is unlocked. On a remembered device, that code can also use the key without the user (ADR 0002, "Consequences"; research #135, "Threat model").

| Threat | Budget data protected today? | Why |
|---|---|---|
| Firestore leak / export, Firebase console or admin access, Google staff | **Yes** | Only ciphertext and the envelope are stored (ADR 0002). Strength rests on the passphrase (PBKDF2 600,000 iterations, `budgetCrypto.ts:10`) |
| A rules bug letting another user read documents | **Yes** for Budget content; no for the rest of Flaner | Same reason |
| XSS in any MFE (all five remotes run in the host document) | **No** | The script can read the passphrase as it is typed, call `decrypt` with the in-memory keys, export the extractable user and account keys, and use the remembered key from IndexedDB on any page visit, even outside the Budget |
| Malicious npm dependency (runtime or build time) | **No** | Its code ships inside the bundle. At build time it also sees `VERCEL_TOKEN` and can deploy anything |
| Compromised deploy (Vercel account or token, GitHub account, CI) | **No** | Same as XSS, for every user, until rolled back. Cached copies in the service worker can outlive the rollback for a while |
| Physical access to a remembered, still signed-in browser (shared or stolen computer) | **No** | Firebase session plus remembered key: the Budget opens without the passphrase |
| Same, but signed out | Partly | Ciphertext needs that user's Firebase session. The key stays in IndexedDB until "Lock budget" |
| Network attacker | **Yes** | HTTPS plus preloaded HSTS on `*.vercel.app` |

**Compared with a typical SPA:** a typical Firebase SPA loses everything to a database leak. Flaner does not, for the Budget. Against code on the origin both are equally exposed, and Flaner's exposure is wider than one app's. Six separately deployed apps form one origin: compromising any remote's deploy, or anything any of them imports, equals compromising the host and the Budget. So the front-end measures below (CSP, supply chain, deploy hardening) are what actually guard the Budget day to day.

## Content Security Policy (assessed first)

### What is wrong today

1. **Report-only with no report endpoint.** Nothing is blocked, and nobody sees the violations.
2. **`https://*.vercel.app` in `script-src`.** Anyone can deploy to a `*.vercel.app` subdomain, so even if enforced, an injected `<script src="https://evil.vercel.app/x.js">` or `import()` would be allowed. [Vercel's own CSP guidance](https://vercel.com/docs/cdn-security/security-headers) says to list specific subdomains, not wildcards.
3. Leftovers: `https://*.firebaseio.com` (Realtime Database, not used), `www.gstatic.com` in `script-src` (no code path found that loads it), and `*.googleapis.com` / `*.firebaseapp.com` wildcards that can be exact.

### What each integration needs

| Integration | Directive and source | Source of the requirement |
|---|---|---|
| Host app, service worker script, manifest, locales of host | `'self'` | `index.html` and `sw.ts` are same-origin |
| Remote code and CSS (`remoteEntry.js`, chunks, `<link rel=stylesheet>` injected by the remote entry) | `script-src` and `style-src`: the 5 exact remote origins per environment | `mf.ts:9`; live `remoteEntry.js` creates stylesheet links |
| Remote locales (i18n `loadPath` on the remote URL) and the service worker's runtime caching of remote assets | `connect-src`: the same remote origins. The SW runs under the CSP of `sw.js`, served with the host header | `mfeRegistry.ts:40-41`, `sw.ts:42-69` |
| Firebase Auth popup | `script-src https://apis.google.com`; `frame-src https://<authDomain>` (`/__/auth/iframe`); `connect-src https://identitytoolkit.googleapis.com https://securetoken.googleapis.com`. The popup window itself is not under the opener's CSP | Firebase Auth SDK 1.13.6 constants (above); [Firebase redirect best practices](https://firebase.google.com/docs/auth/web/redirect-best-practices) (cross-origin auth iframe) |
| Firestore | `connect-src https://firestore.googleapis.com` | live bundle (`firestore.googleapis.com`) |
| Sentry (events, Replay worker) | `connect-src https://o4512534402433024.ingest.de.sentry.io`; `worker-src 'self' blob:` | [Sentry Replay troubleshooting](https://docs.sentry.io/platforms/javascript/session-replay/troubleshooting/) ("include `worker-src 'self' blob:`") |
| Cloudinary | `img-src https://res.cloudinary.com`; `connect-src https://api.cloudinary.com` (unsigned upload) | live bundle `api.cloudinary.com/v1_1/…/image/upload` |
| Currency rates | `connect-src https://api.frankfurter.dev` | current policy; `packages/*/src` |
| Google avatars, DiceBear | `img-src https://lh3.googleusercontent.com https://api.dicebear.com` | current policy. DiceBear is not referenced in `packages/*/src`; it may come from stored URLs (unverified, keep until reports show it unused) |
| Radix (`react-style-singleton`), sonner | `style-src 'unsafe-inline'`: both inject `<style>` elements at runtime | `node_modules/react-style-singleton/dist/es2015/singleton.js`, `node_modules/sonner/dist/index.mjs` |

No directive needs `'unsafe-eval'` or inline scripts.

### Allowlist vs nonces / hashes / `'strict-dynamic'`

- [web.dev "Strict CSP"](https://web.dev/articles/strict-csp) says host allowlists "can be bypassed in most configurations". It recommends nonces for server-rendered pages and **hashes plus `'strict-dynamic'`** for static SPAs.
- **Nonces** need a per-response value in the HTML. Flaner is static files on Vercel with no server rendering, so nonces would need Vercel middleware. Not worth it.
- **Hashes + `'strict-dynamic'`** would need a small inline loader whose hash is in the policy, and that loader would add the entry script. Vite's emitted `<link rel="modulepreload">` tags are parser-inserted, so `'strict-dynamic'` would ignore the host allowlist that currently permits them. That means a post-build step rewriting `index.html`. Whether MF's `import()` of cross-origin remotes inherits trust under a hash-based `'strict-dynamic'` policy is **unverified** and needs a prototype. Effort: high. Risk: MFE loading.
- **Recommendation:** first enforce an **exact-host allowlist**. Most of the gain comes from dropping `*.vercel.app`. Every remaining script host is ours or Google's. Residual risk: `apis.google.com` serves JSONP-style endpoints that are classic allowlist bypasses, though an attacker still needs an injection point first (web.dev above). Revisit `'strict-dynamic'` as a later prototype.
- **`style-src 'unsafe-inline'`:** keep. React `style={}` props are set through the CSSOM and are not blocked by CSP, but the injected `<style>` elements above would be. CSS injection still needs an HTML injection first. React renders no raw HTML here (no `dangerouslySetInnerHTML`, per the issue triage). Low residual risk.
- **Trusted Types:** Baseline since February 2026 ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API)). `require-trusted-types-for 'script'` would flag Firebase Auth's `script.src` assignment for `api.js` and any library writing `innerHTML`. That means a default policy or per-library allowances. Free, medium effort, high risk to sign-in. Do it later, first as a separate report-only header.

### Draft policy (one header for DEV, PROD and Preview)

The host's `vercel.json` serves every environment, so the draft lists both sets of remote and auth hosts. The DEV hosts in PROD let PROD load only our own DEV deployments, an accepted trade-off. Splitting per host with a `has` condition would be stricter but is **unverified** in Vercel's config.

```
default-src 'self';
script-src 'self' https://apis.google.com
  https://flaner-community.vercel.app https://flaner-planning.vercel.app https://flaner-settings.vercel.app https://flaner-shopping.vercel.app https://flaner-tools.vercel.app
  https://flaner-community-dev.vercel.app https://flaner-planning-dev.vercel.app https://flaner-settings-dev.vercel.app https://flaner-shopping-dev.vercel.app https://flaner-tools-dev.vercel.app;
style-src 'self' 'unsafe-inline' <the same 10 remote origins>;
img-src 'self' data: blob: https://res.cloudinary.com https://lh3.googleusercontent.com https://api.dicebear.com;
font-src 'self' data:;
connect-src 'self' <the same 10 remote origins>
  https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com
  https://api.cloudinary.com https://api.frankfurter.dev https://o4512534402433024.ingest.de.sentry.io;
frame-src https://flaner-v2.firebaseapp.com https://flaner-v2-dev.firebaseapp.com https://accounts.google.com https://apis.google.com;
worker-src 'self' blob:;
manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';
report-uri https://o4512534402433024.ingest.de.sentry.io/api/<project-id>/security/?sentry_key=<public-key>;
report-to csp
```

Plus `Reporting-Endpoints: csp="<the same Sentry URL>"`. Sentry recommends sending both `report-uri` and `report-to`, because `report-to` support is still limited ([Sentry: security policy reporting](https://docs.sentry.io/platforms/javascript/security-policy-reporting/), format `https://o<org>.ingest…/api/<project>/security/?sentry_key=<key>`). The header value must be one line in `vercel.json`. `frame-ancestors` takes effect only in the enforced header ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)).

### Rollout

1. **Report-only, exact hosts, reporting to Sentry.** Replace the current report-only value with the draft. Merge to `develop` and watch DEV, then PROD, for about a week. Tag the reports by environment (Sentry's `sentry_environment` query parameter on the report URL; unverified detail). How CSP reports count against the free Sentry quota is **unverified**, so check usage after the first days.
2. **Manual test on a Preview and on DEV:** Google sign-in (popup), sign-out, Firestore reads and writes, avatar upload (Cloudinary), currency rates, every MFE route, a forced error (Sentry event plus Replay), service-worker update toast and offline page. E2E runs on Vite dev servers without `vercel.json` headers, so it cannot catch CSP breaks.
3. **Enforce.** Rename the header to `Content-Security-Policy` and keep `report-uri`. Keep an empty report-only slot for the next tightening (Trusted Types, dropping `apis.google.com` wildcards and similar).
4. **Rollback:** a one-line revert of `packages/core/vercel.json` and a redeploy. Every new third-party host (for example App Check's reCAPTCHA) needs a policy change in the same PR.

## Other headers

| Header | Host today | Remotes today | Recommendation | Stops | Cost / effort / break risk |
|---|---|---|---|---|---|
| `Strict-Transport-Security` | Sent by Vercel (preload) | Sent by Vercel | **Nothing to do**; `.vercel.app` is on the preload list | SSL stripping | — |
| `X-Content-Type-Options: nosniff` | Yes | **No** | Add to the remotes | MIME confusion on remote files (module scripts already require a JS MIME type, so small gain) | free / XS / none |
| `X-Frame-Options: DENY` + `frame-ancestors 'none'` | XFO only | n/a (no HTML) | Keep XFO and add `frame-ancestors 'none'` in the enforced CSP. Browsers that support `frame-ancestors` ignore XFO ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)) | Clickjacking | free / XS / none |
| `Referrer-Policy` | Yes | n/a | Keep | URL leaks | — |
| `Permissions-Policy` | **No** | n/a | `camera=(), microphone=(), geolocation=(), payment=(), usb=()`. The app only uses `navigator.clipboard.writeText` (`GroupDetailsView.tsx:111`, `RecoveryKeyDisplay.tsx:20`), which this list does not affect | Injected code prompting for powerful features | free / XS / low |
| `Cross-Origin-Opener-Policy` | **No** | n/a | Optional: `same-origin-allow-popups` keeps the opener link only to popups with COOP `unsafe-none` ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy)). The Firebase popup passes through `firebaseapp.com` and then `accounts.google.com`, so the effect on `window.closed` polling must be tested | Cross-window attacks from pages Flaner opens | free / S / **medium (sign-in)**. Later |
| `Cross-Origin-Embedder-Policy` | No | No | **Do not add.** `require-corp` would block cross-origin avatars and Cloudinary images unless they send CORP / CORS. Flaner needs no cross-origin isolation (no `SharedArrayBuffer`) | — | — |
| `Access-Control-Allow-Origin: *` | Yes (Vercel default for static files) | Yes (set) | Keep. Module scripts are CORS fetches, so the remotes need it. The files are public anyway | — | — |

## Module Federation

- **Trust boundary:** a remote is not sandboxed. Its code runs in the host document with full access to Firebase Auth, IndexedDB and the Budget. The real boundary is "who can deploy any of the six Vercel projects". Today that is one Vercel token in one workflow (`deploy-vercel.yml:75-76`).
- **Subresource Integrity:** `import()` has no integrity attribute. The only browser route is an import map with an `integrity` section ([MDN importmap](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap)). It needs every remote's chunk hashes known when the host is built, which couples all deploys. Neither `@module-federation/vite` nor the runtime emits or checks integrity (`load.js:41`). Effort: high. **It stops only** a remote origin serving different files than the host build expected. Anyone able to do that with our token can also redeploy the host. Not worth it now.
- **Per-release pinned remote URLs** (immutable deployment URLs instead of the `flaner-<app>` aliases): same coupling, and Standard Deployment Protection would block those generated URLs ([Vercel: Deployment Protection](https://vercel.com/docs/deployment-protection)). It stops only an alias being re-pointed without a host deploy. Not worth it now.
- **Building the remotes into the host at deploy time:** one origin, one artifact, SRI-able, but it gives up independent deploys, which is the reason for the MF setup, and means reworking `mfeRegistry` / CI. Since all six apps already share one CI and one token, the security gain is small. **Not justified now**; revisit only if remotes ever get different owners.
- **Service worker after a bad deploy:** hashed chunk names mean a rolled-back `remoteEntry.js` stops referencing bad chunks. A cached bad `remoteEntry.js` is served only when the network is slower than 2 s or offline (`sw.ts:45-46`). Low risk. Incident note: roll back all affected apps, then ship a host deploy so the SW update toast appears.

## Supply chain and accounts

| Measure | Stops | Cost | Effort | Break risk |
|---|---|---|---|---|
| Turn on Dependabot alerts and security updates (repo Settings → Code security) | Known-vulnerable dependencies going unnoticed | free (public repo) | XS | none (PRs only) |
| Add `.github/dependabot.yml` for `npm` (grouped, weekly) and `github-actions` | Drift; keeps SHA pins current | free | S | low (PR noise) |
| Turn on secret scanning and push protection | Committed tokens (Vercel, Sentry, service account) | free (public repo) | XS | none |
| Pin actions to full commit SHAs and set the repo's `sha_pinning_required` (exposed by `/actions/permissions`) | A moved tag on an action repo. Lower risk here because only GitHub-owned actions are used. GitHub recommends SHA pinning, and Dependabot still updates SHA pins but does not alert on them ([GitHub: secure use](https://docs.github.com/en/actions/reference/security/secure-use)) | free | S | low |
| Move `VERCEL_TOKEN` from job `env` to the `vercel pull/build/deploy` steps only | Install scripts reading the token during `npm ci` (the build step still runs all build-time dependencies with it) | free | XS | low |
| CI check that every `resolved` URL in `package-lock.json` is `https://registry.npmjs.org/`, plus `npm audit signatures` | Lockfile tampering in a PR; tampered registry tarballs | free | S | low |
| Required reviewer on the `firebase-prod` environment | A workflow change deploying rules to PROD without a second look. Weak for a solo maintainer, since `master` is already PR-only via rulesets | free | XS | low (extra click) |
| Account hardening (maintainer checklist, not code): 2FA with passkey / app on GitHub, Vercel, Google (Firebase owner), Sentry, Cloudinary; Vercel token with an expiry; review Vercel team members | Account takeover = compromised deploy | free | XS | none. **Unverified**: current 2FA state and token expiry could not be checked |
| Fork PRs | Already safe: secrets are not passed to workflows from forks ([GitHub: secure use](https://docs.github.com/en/actions/reference/security/secure-use)) | — | — | — |

Not now (paid): Vercel Password Protection ($20/month/project on Pro, unavailable on Hobby, [Vercel docs](https://vercel.com/docs/deployment-protection)), Vercel Page Integrity (Priority projects), Socket / Snyk paid tiers.

## Budget-specific

| Measure | Stops | Cost | Effort | Break risk |
|---|---|---|---|---|
| **"Remember this device" off by default** and a one-line hint ("don't tick on a shared computer") | Leaving a usable key on shared or borrowed computers by accident | free | XS | none (users with remembered devices keep them) |
| **Forget the remembered key on sign-out** (call `forgetBudget(uid)` before `signOut`) | Key left in IndexedDB after the user signs out on a shared computer | free | XS | low (passphrase again after each sign-out) |
| Idle auto-lock (for example 15 min without input drops the in-memory budget) | Walk-up access to an unlocked tab. **Not** XSS, which acts instantly. With a remembered device it would reopen silently, so it only helps non-remembered sessions | free | S | low |
| Passphrase input exposure | Already `type="password"`, `autocomplete="current-password"` (`PassphraseUnlockForm.tsx:39-40`), Replay masks text. The remaining threat is script on the origin, covered by CSP | — | — | — |
| Unwrap keys non-extractable where re-wrapping is not needed | Turns "decrypt while unlocked" into "cannot take the keys away". **Encryption design change, out of scope here**: raise in #247 | free | M | medium (re-wrap paths: passphrase change, sharing) |
| Firebase App Check (reCAPTCHA Enterprise on web) | Scripted use of the public API key from outside the real app: quota burning on Spark, bulk sign-ups. **Not** XSS or a signed-in attacker in the app; Firestore rules stay the real access control | free up to 10,000 assessments/month ([Firebase App Check](https://firebase.google.com/docs/app-check)). Whether reCAPTCHA Enterprise needs a billing account on a Spark project is **unverified** | M (debug provider for emulators / E2E, new CSP hosts) | medium. Auth enforcement is still "Preview" (same page). **Not now** |

## Recommended, prioritised shortlist

1. **CSP: exact hosts plus Sentry reporting, still report-only.** Free, S, no break risk while report-only. Closes the `*.vercel.app` hole and makes violations visible.
2. **Enforce that CSP (with `frame-ancestors 'none'`) after a clean week of reports and the manual test.** Free, S, medium risk (sign-in, MFE loading), one-line revert.
3. **Turn on GitHub's free security features:** Dependabot alerts and security updates, secret scanning, push protection, plus `dependabot.yml` for npm and actions. Free, XS–S, no break risk.
4. **Remembered devices:** off by default and forgotten on sign-out. Free, XS, low risk.
5. **CI hardening:** SHA-pinned actions with `sha_pinning_required`, `VERCEL_TOKEN` scoped to steps, lockfile registry check and `npm audit signatures`. Free, S, low risk.
6. **Account hardening checklist** (maintainer, no issue needed): 2FA everywhere, Vercel token expiry.
7. **Small headers:** `Permissions-Policy` on the host, `nosniff` on the remotes. Free, XS, low risk.
8. **Later:** Trusted Types (report-only first), COOP `same-origin-allow-popups` test, a strict-CSP (`'strict-dynamic'`) prototype, idle auto-lock, App Check. Raise non-extractable unwrapping in #247.

Not now: SRI or pinned remote URLs, building remotes into the host, paid Vercel / scanner features.

## Proposed follow-up issues

Created only after the maintainer agrees.

1. **CSP: exact hosts and Sentry reporting (report-only)**
   - Context: the host CSP is report-only, allows `https://*.vercel.app` and reports nowhere (this research, "Content Security Policy").
   - Goal: replace the policy with the draft above, still `Content-Security-Policy-Report-Only`, reporting to Sentry's security endpoint.
   - Acceptance: the header on DEV and PROD matches the draft (no `*.vercel.app`, no `*.firebaseio.com`). `report-uri` plus `Reporting-Endpoints` point at Sentry. A test violation shows up in Sentry. Manual test: sign-in, every MFE, Cloudinary upload, currency rates, Sentry error, SW update all work with zero unexpected reports.
2. **CSP: enforce**
   - Context: follows issue 1 after about a week of reports.
   - Goal: switch to `Content-Security-Policy` and add `frame-ancestors 'none'`.
   - Acceptance: enforced header live on DEV, then PROD. The manual test from issue 1 passes on the Preview and on DEV. Rollback steps are written in the PR.
3. **Turn on GitHub security features and Dependabot config**
   - Context: Dependabot alerts / updates, secret scanning and push protection are off on a public repo, and `npm audit` shows 10 advisories in `dependencies`.
   - Goal: enable them and add `.github/dependabot.yml` (npm grouped weekly, github-actions).
   - Acceptance: the settings API shows all enabled. The first Dependabot PRs open. Critical and high advisories are triaged (fixed or dismissed with a reason).
4. **CI supply-chain hardening**
   - Context: actions pinned by tag, `sha_pinning_required: false`, `VERCEL_TOKEN` in job env during `npm ci`.
   - Goal: SHA-pin every action (with Dependabot keeping pins current), set `sha_pinning_required`, move `VERCEL_TOKEN` to step env, add a lockfile registry check and `npm audit signatures` to CI.
   - Acceptance: no `uses: …@v*` left. The repo setting is on. Deploys still succeed. CI fails on a lockfile entry from another registry.
5. **Budget: safer remembered devices**
   - Context: "Remember this device" defaults to on, and sign-out keeps the key (`PassphraseUnlockForm.tsx:19`, `ShellLayout.tsx:316`).
   - Goal: default off, with a shared-computer hint (i18n EN / PL), and forget the remembered key on sign-out.
   - Acceptance: a fresh unlock form shows the box unticked. After sign-out the `flaner-budget` IndexedDB record for that uid is gone and the next sign-in asks for the passphrase. Unit test for sign-out forgetting. GLOSSARY "Remembered device" updated.
6. **Small security headers**
   - Context: no `Permissions-Policy` on the host, no `nosniff` on the remotes.
   - Goal: add both in the `vercel.json` files.
   - Acceptance: live headers show them on the host and all five remotes. Sign-in, clipboard copy (recovery key, group link) and MFE loading still work.

Note for #247 (no new issue): consider unwrapping the user key and account keys non-extractable outside the code paths that re-wrap them.

## Unverified

- Whether Vercel `headers` can match per host (`has: [{ type: "host" }]`) to split the DEV and PROD policies.
- How `import()` of cross-origin remotes behaves under a hash-based `'strict-dynamic'` policy.
- Whether `www.gstatic.com` or `api.dicebear.com` is still needed (report-only data will tell).
- How CSP reports count against the Sentry free quota, and Sentry's environment tag parameter for reports.
- Whether reCAPTCHA Enterprise for App Check needs billing on a Spark project.
- Current 2FA state on the GitHub, Vercel, Google, Sentry and Cloudinary accounts, and the Vercel token's expiry.
