# A Vercel Function that sends push notifications on demand

Research for #449 (part of the map #448), 2026-12-25. Input for the grilling ticket #451. Firebase Cloud Messaging (FCM) itself is covered by #450.

## Short answer

**Yes. A Vercel Function on the free (Hobby) plan can send Flaner's pushes on demand, and it fits the current deployment.** The Cron limit does not matter, because the sender's app calls the function directly over HTTP. A local prebuilt build with the CLI version our workflow pins produced the function, and the catch-all rewrite sits after the step that serves it.

**Recommendation**

1. Put one function in the existing host project, `packages/core/api/push.ts`, served as `/api/push`. The call is then same-origin: no CORS, no CSP change, no seventh project.
2. Go keyless: Vercel OIDC with Google Workload Identity Federation (WIF), so no service account key exists anywhere. Prove it with a small spike on DEV first, because one prerequisite (a Google project without billing) could not be verified.
3. Use `jose` to verify the caller's Firebase ID token and `google-auth-library` for Google access tokens, with plain REST calls to Firestore and FCM. `firebase-admin` 14.7.0 cannot open Firestore with a custom keyless credential.
4. If WIF fails, use a service account key stored as a Vercel **Secret** and change our CI check to allow that one name. Never store the key as Config.
5. Verifying the token is not enough. `firestore.rules` lets any signed-in user write a notification to any other user, so the function would forward spam unless #451 adds a stricter condition.

## How the sources were read

`vercel.com`, `firebase.google.com`, `docs.cloud.google.com` and `developers.cloudflare.com` could not be opened from this session (blocked by its network settings). Claims about them come from **search excerpts of the official pages**, restricted to those domains, and are marked **[excerpt]**. The linked page is the one to check before relying on a number. Claims marked **[tested]** were run locally, and **[source]** means the library's published code or this repo was read.

## 1. Free plan limits

| Limit (Hobby) | Value | Source |
| --- | --- | --- |
| Invocations | 1,000,000 per month | [Hobby plan](https://vercel.com/docs/plans/hobby) [excerpt] |
| Active CPU | 4 CPU-hours per month | [Hobby plan](https://vercel.com/docs/plans/hobby) [excerpt] |
| Provisioned memory | 360 GB-hours per month | [Limits](https://vercel.com/docs/limits) [excerpt] |
| Duration | 300 s, both default and maximum | [Functions limits](https://vercel.com/docs/functions/limitations) [excerpt] |
| Memory / CPU per instance | 2 GB / 1 vCPU | [Functions limits](https://vercel.com/docs/functions/limitations) [excerpt] |
| Bundle size | 250 MB uncompressed | [Functions limits](https://vercel.com/docs/functions/limitations) [excerpt] |
| Region | one, any; default `iad1` (Washington, D.C.) | [Regions](https://vercel.com/docs/functions/configuring-functions/region) [excerpt] |
| Runtime logs | kept for 1 hour | [Limits](https://vercel.com/docs/limits) [excerpt] |

These numbers assume Fluid compute, the default for projects created since 2025-04-23 ([What is compute](https://vercel.com/docs/fundamentals/what-is-compute) [excerpt]). A [community thread](https://community.vercel.com/t/vercel-hobby-plan-function-invocation-limit-discrepancy-1-million-vs-100k-notification/32767) reports a 100,000 limit without it, so check that it is on for `flaner`.

**What that buys (our estimate, not a Vercel figure).** At an assumed 50 ms of CPU per send, 4 CPU-hours cover about 288,000 sends a month. At one second of wall time and no shared instances, 360 GB-hours at 2 GB cover about 648,000. CPU runs out first, far above what Flaner needs.

**When a limit is exceeded.** Vercel can pause the Hobby team, and in most cases the feature stays unavailable until 30 days have passed. A paused team does not resume by itself ([Hobby plan](https://vercel.com/docs/plans/hobby), [Fair use](https://vercel.com/docs/limits/fair-use-guidelines) [excerpt]). There is no bill, but because the pause applies to the team, abuse of the push function could take the whole app offline. A separate project in the same team would probably not isolate it.

**Terms.** Hobby is for personal or non-commercial use only, and Vercel may change its conditions at any time ([Terms](https://vercel.com/legal/terms) [excerpt]). This already applies to Flaner; the function changes nothing.

**Cold starts.** Vercel's blog says keeping an instance always warm covers production on Pro and Enterprise ([Scale to one](https://vercel.com/blog/scale-to-one-how-fluid-solves-cold-starts) [excerpt]), so expect cold starts on Hobby. No official figure was found. Module loading alone, measured on this session's machine (Node 22, three runs each) [tested]:

| Function dependencies | Function size | Load time |
| --- | --- | --- |
| `firebase-admin` (auth, firestore, messaging) | 12 MB, 894 files | about 180 ms |
| `jose` + `google-auth-library` + `@vercel/oidc` | 1.3 MB, 267 files | about 55 ms |
| `jose` only | 126 KB, 51 files | about 16 ms |

Either choice fits "within seconds". Set `regions` in `vercel.json` near the Firestore database, whose location is not recorded in the repo.

**Cron.** The limit covers scheduled runs only; an HTTP call to a function counts against invocations.

- Cron Jobs on Hobby: at most once a day, at any point within the chosen hour ([Cron usage](https://vercel.com/docs/cron-jobs/usage-and-pricing) [excerpt]).
- **New:** Cron Jobs are becoming legacy. Their successor, Vercel Schedules (public beta), allows a run every 15 minutes on Hobby, with 5,000 runs per billing period ([Schedules limits](https://vercel.com/docs/schedules/limits), [changelog](https://vercel.com/changelog/vercel-cron-jobs-will-migrate-to-schedules) [excerpt]). Push does not need it, but it weakens the "once a day" assumption behind the reminders in #67.

## 2. Shipping it with our deployment

**Where it lives.** `flaner` has its Root Directory at `packages/core`, so the file is `packages/core/api/push.ts`.

**It survives the prebuilt build [tested].** `vercel@65.14.0`, the version in `deploy-vercel.yml`, ran `vercel build` offline on a scratch project with our `packages/core/vercel.json` (only `buildCommand` replaced by a stub), our two tsconfig files and a TypeScript function:

- The output contained `.vercel/output/functions/api/push.func` beside `static/`. `vercel deploy --prebuilt` uploads that directory.
- The result was the same with the framework preset set to "Other" and to "Vite".
- Type errors matter: `tsconfig.base.json` sets `noEmitOnError`, and an unresolved type made the build fail with `Emit skipped`. That is a useful guard, but note that `packages/core/tsconfig.json` includes only `src`, so `core:typecheck` would not check `api/`.

**The rewrite does not shadow it [tested, plus docs].** The generated `config.json` orders its routes as headers, then `handle: filesystem`, then `/monitoring`, then `/(.*)` → `/index.html`. Vercel documents that the filesystem, which includes functions, is checked before rewrites ([vercel.json](https://vercel.com/docs/project-configuration/vercel-json) [excerpt]). `vercel.json` therefore needs no change. One side effect: a mistyped `/api/...` path returns `index.html` with status 200, so the client must check for the expected JSON, not only `response.ok`.

**Same project or a separate one?**

| | In `core` (recommended) | Separate project |
| --- | --- | --- |
| Browser access | same origin; `connect-src 'self'` already allows it, from MFE code too | needs CORS and a new CSP origin per environment |
| Deployment | existing job | new project, workflow entry, DEV alias |
| Version match with the app | always the same commit | can drift |
| Secrets, if a key is used | in the project whose build runs the whole front-end toolchain | separated from the front end |

Isolating a secret is the only real argument for a separate project, and the keyless option removes it.

**Local work.** `npm run dev` and `dev:emulators` start Vite, which does not serve `api/`. Development and E2E need a small dev-server handler, or push switched off.

## 3. Verifying the caller

**The ID token.** The app sends `Authorization: Bearer <ID token>`. Firebase documents verification with any JWT library: `alg` is RS256; `kid` matches one of Google's keys; `aud` is the project ID; `iss` is `https://securetoken.google.com/<projectId>`; `exp` is in the future; `iat` and `auth_time` are in the past; `sub` is non-empty and is the uid ([Verify ID tokens](https://firebase.google.com/docs/auth/admin/verify-id-tokens) [excerpt]). This needs only the project ID, no secret.

- **`jose`** does this with `jwtVerify` and a remote key set. Google serves the keys in JWK form at `https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`, with a cache lifetime of several hours [tested]. Our code must check `auth_time` and `sub` itself.
- **`firebase-admin`** does it with `verifyIdToken`, which also needs only a project ID [source: `lib/auth/token-verifier.js`]. The repo already has it as a dev dependency. It also handles the Auth emulator's tokens, which a `jose` version has to special-case.

**Reading Firestore.** The function needs the recipient's device tokens, which the sender must not be able to read, so it reads as a service account and bypasses the rules.

`firebase-admin` 14.7.0 opens Firestore only with a service account key or application default credentials. Any other credential throws "Must initialize the SDK with a certificate credential or application default credentials" [source: `lib/firestore/firestore-internal.js`]. A WIF client built in code, as Vercel's guide does it, is such a credential. Hence REST calls with `google-auth-library` for the keyless route; `firebase-admin` stays convenient for the key route.

**Authorization is the open problem.** In `firestore.rules`, creating `users/{userId}/notifications/{notifId}` requires only a signed-in user, `senderUid` equal to the caller, `read == false`, a known `type` and no unknown fields. No relationship to the recipient is checked, and `senderUsername`, `groupName` and `eventName` are free text [source]. Today that allows an unwanted row in a list. With push it would put chosen text on a stranger's lock screen. The function should at least:

- accept only a recipient uid and a notification ID, never text;
- read that notification and require `senderUid` to equal the token's `sub`;
- require it to be recent by Firestore's own `createTime`, since the `createdAt` field is set by the client;
- take the sender's name from their profile, not from the notification;
- send each notification once, so that repeating the call does not repeat the push.

## 4. Secrets

**How prebuilt builds treat variables.** `vercel pull` writes `[SENSITIVE]` in place of a Secret's value, and our workflow then fails the deployment for any such variable. That protects `VITE_*` values, which are inlined during the build. A function reads `process.env` at runtime instead. In the local test, a variable holding `[SENSITIVE]` did not appear anywhere in the build output, and the function's `environment` was empty [tested]. Vercel says functions take their values from the running deployment ([Environment variables](https://vercel.com/docs/environment-variables) [excerpt]). So a Secret should reach the function with its real value, but only a real deployment can prove that.

| Option | Assessment |
| --- | --- |
| Key as **Config** | Rejected. The value stays readable in Vercel, and `vercel pull` writes it to disk on the CI runner in every `core` deploy job, before project build code runs. |
| Key as **Secret** | Workable. Production holds the PROD key and Preview the DEV key. The "Check for Sensitive Vercel vars" step must allow this one name. A changed value takes effect only after a new deployment. |
| **Keyless (OIDC + WIF)** | Recommended. Only non-secret identifiers are stored, as Config, so the CI check stays as it is. |

**Does keyless work on the free plan?**

- *Vercel side: yes.* OIDC federation is available on all plans ([OIDC](https://vercel.com/docs/oidc), [overview](https://vercel.com/i/oidc-federation-ci-tokens) [excerpt]).
- *How it works.* The function receives a token in the `x-vercel-oidc-token` header [source: `@vercel/oidc` 6.0.8]. Its subject is `owner:<team>:project:<project>:environment:<production|preview>` and it lasts two hours ([OIDC reference](https://vercel.com/docs/oidc/reference) [excerpt]). Vercel's [Google Cloud guide](https://vercel.com/docs/oidc/gcp) [excerpt] exchanges it through Google's token service and impersonates a service account, using `ExternalAccountClient`. The token must be read inside the request handler, not at module level.
- *DEV and PROD separation is enforced by Google.* `flaner-v2` would trust only the `production` subject and `flaner-v2-dev` only `preview`. Every PR preview can then act as the DEV sender, which matches how previews already use DEV.
- *Google side: probably, not confirmed.* Google describes IAM as free of charge ([IAM](https://cloud.google.com/products/iam) [excerpt]) and recommends WIF over long-lived keys ([key best practices](https://docs.cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys) [excerpt]). No page was found saying whether a pool can be created in a Spark project with no billing account. Google's [billing overview](https://docs.cloud.google.com/docs/get-started/learn-about-billing) [excerpt] requires billing for Google Cloud services in general, with Firebase among the exceptions.

Either way, use a dedicated service account with only the roles for sending FCM messages and reading Firestore. #450 should name the FCM role.

## 5. Abuse protection for free

- **WAF rate limiting:** one rule per project on Hobby, within three custom firewall rules. It counts by IP or JA4 digest in a fixed window of 10 seconds to 10 minutes, with 1,000,000 allowed requests included ([Rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) [excerpt]). One rule on `/api/push` is enough as a coarse shield that acts before the function runs. It is configured in the dashboard, not in the repo.
- **Per-user limit:** the free rule cannot count by user. `checkRateLimit` in `@vercel/firewall` accepts a custom key, but whether Hobby allows it is unclear ([SDK](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting-sdk) [excerpt]). A counter in Firestore is the dependable alternative.
- **DDoS mitigation** is described as always on ([Vercel Academy](https://vercel.com/academy/optimize-your-vercel-account/firewall-rules) [excerpt]).
- **Order of checks:** reject a missing or invalid token before any Firestore read. That protects the Spark plan's 50,000 free reads a day ([Firestore quotas](https://firebase.google.com/docs/firestore/quotas) [excerpt]), which the app itself also uses.

**Lost pushes.** The sender's app starts the call, so closing the app right after the write can lose it, as the map accepts. By default a function is not cancelled when the client disconnects; cancellation is opt-in ([Functions API](https://vercel.com/docs/functions/functions-api-reference) [excerpt]).

## 6. Fallback host

**Cloudflare Workers** is the best fallback. Its free plan gives 100,000 requests a day, 50 subrequests per invocation and 10 ms of CPU per request ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/) [excerpt]). The CPU limit is tight but plausible: one RS256 signature plus one verification with `jose` took about 1 ms of CPU, and 3 ms on the first run [tested, in Node on this machine]. It rules out `firebase-admin` in practice. The costs are a separate origin (CORS, CSP), a second deployment pipeline and a stored service account key, since Vercel's OIDC tokens are not available there.

**Netlify** is weaker: its free plan has 300 credits a month shared by deploys, compute and traffic, and pauses projects when they run out ([Netlify credits](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) [excerpt]).

Writing the function against the standard `Request` / `Response` types with `jose` and `fetch` keeps a move to Cloudflare cheap.

## Unverified

- Every **[excerpt]** claim against the full page, above all the limits table and the 30-day pause.
- Whether WIF works in a Firebase Spark project with no billing account.
- A real `--prebuilt` deployment: that `/api/push` answers, that a Secret arrives with its real value and that the OIDC header is present. Nothing was deployed.
- Cold start time on Hobby, and whether Fluid compute is on for `flaner`.
- Whether requests blocked by the firewall count against Hobby usage.
- Whether FCM accepts WIF identities directly. Impersonating a service account avoids the question.

## For the grilling ticket #451

1. **Who may push to whom?** Tighten the notification rules, check the relationship in the function for each notification type, or push only for some types. This is the most important decision.
2. **Keyless or key?** Suggested: a DEV spike covering the WIF setup and one deployed function. It settles most of the list above.
3. **Same project as `core`?** Suggested: yes, accepting that exceeding a limit could pause the whole app.
4. **`jose` with REST, or `firebase-admin`?** This follows from decision 2.
5. **How is a push sent only once,** and where is that recorded?
6. **Which limits per user,** and is a Firestore counter worth its reads and writes?
7. **How do failures become visible?** Runtime logs last one hour, so Sentry in the function is the likely answer.
8. **What happens locally and in E2E,** where Vite does not serve the function?
