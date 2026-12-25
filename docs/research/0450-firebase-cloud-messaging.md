# Firebase Cloud Messaging for push notifications in the Flaner PWA

Research for #450 (part of the map #448), 2026-12-25. Input for the grilling tickets #451, #452 and #453. Hosting, the Vercel Function and its secrets are covered by #449.

## Short answer

FCM fits and costs nothing on the Spark plan. It cannot send without a server, because every send needs an access token that belongs to a service account. It does not need its own `firebase-messaging-sw.js`: our existing `sw.ts` can receive the pushes.

**Recommendation: use FCM, but only the thin part of it.**

1. **In the window:** load `firebase/messaging` lazily, after the user opts in, and use the new `register()` / `onRegistered()` API. Do not start with `getToken()`: it is deprecated in the version we have installed.
2. **In the worker:** write a small `push` and `notificationclick` handler in `sw.ts` instead of adding the Firebase SDK to the worker. The SDK costs about 16 kB gzip there and its click handler does not open the right view.
3. **In the message:** send data-only messages with `webpush.headers.Urgency: "high"`, a short TTL, and the text already in the recipient's language.
4. **On the server:** use a dedicated service account with a custom role that holds `cloudmessaging.messages.create`, plus the Firestore read permissions the function needs.

Plain Web Push is a real alternative, not a poor one. It is smaller and needs no CSP change. FCM wins narrowly: one Google credential covers sending and Firestore, there is no VAPID private key to guard, and a later native wrapper (#67) could use the same sender. Keep the sending code behind one function so that a switch stays cheap.

## How this was researched

- **Read or run directly:** the installed SDK (`firebase` 12.19.0, `@firebase/messaging` 0.13.3), `firebase-admin` 14.5.0, `firebase-tools` 15.40.0, Google's generated FCM v1 client `@googleapis/fcm` 15.2.2, MDN's `@mdn/browser-compat-data` 8.1.14, our repo, and a local Chromium experiment.
- **Read only as search extracts:** firebase.google.com, docs.cloud.google.com, web.dev, developer.chrome.com, developer.android.com, MDN, W3C and webkit.org. The session's network settings block firebase.google.com, so the pages could not be opened in full. Claims from them are marked **[extract]**. The two or three that carry a decision should be opened once by a person.
- Nothing was sent through a real Firebase project, and no phone was used.

## 1. Cost and limits

- FCM has no cost on Spark or Blaze, and no usage cap of its own **[extract]** ([pricing](https://firebase.google.com/pricing), [pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)). What the function reads from Firestore still counts against the Firestore free quota.
- Limits **[extract]** ([throttling and quotas](https://firebase.google.com/docs/cloud-messaging/throttling-and-quotas)):

| Limit | Value |
| --- | --- |
| Messages per project | 600,000 per minute |
| Messages to one Android device | 240 per minute, 5,000 per hour |
| Collapsible messages to one device | burst of 20, then one more every 3 minutes |
| Concurrent topic fan-outs | 1,000 per project |

- The per-device and collapsible limits are documented for Android apps. Whether they apply in the same way to a web registration is not stated in what could be read.
- The payload limit is 4,096 bytes for notification and data messages **[extract]** ([message types](https://firebase.google.com/docs/cloud-messaging/customize-messages/set-message-type)). Long names must therefore be clipped, but there is plenty of room.
- No limit on the number of registrations was found.
- Chrome adds its own limit for disruptive sites: never below 1,000 pushes per minute, answered with HTTP 429 above it **[extract]** ([Chrome blog](https://developer.chrome.com/blog/web-push-rate-limits)). It is irrelevant at our scale.

**Sending without a server is not possible.** The HTTP v1 API needs a short-lived OAuth token derived from a service account **[extract]** ([send with v1](https://firebase.google.com/docs/cloud-messaging/send/v1-api)). Shipping that credential in the app would let anyone message every user.

## 2. FCM versus plain Web Push

On Chrome both use the same transport: a plain Web Push subscription in Chrome also has an `fcm.googleapis.com` endpoint **[extract]** ([web.dev overview](https://web.dev/push-notifications-overview)). The difference is who manages the subscription and signs the request.

Gzip sizes were measured with esbuild (`--bundle --minify`, target `chrome89`, `gzip -9`):

| Piece | FCM | Plain Web Push |
| --- | --- | --- |
| Window, added to app + auth + firestore | 8.0 kB (`register` and `getToken` alike) | 0.2 kB |
| Window, as a standalone bundle | 16.1 kB | 0.2 kB |
| Worker, with the SDK (optional) | about 16.3 kB | – |
| Worker, own handler | under 1 kB | under 1 kB |

The window part would be a lazy chunk, so `core`'s `entryKb` budget (38) should not move. It counts towards `totalKb` (790), because `scripts/bundle-size.mjs` adds up every `.js` in `dist`, `sw.js` included. The real chunk lies between 8 and 16 kB, depending on how much Rollup shares. The current headroom was not measured. `injectManifest` also precaches the chunk for everyone, including people who never opt in.

| | FCM | Plain Web Push (VAPID) |
| --- | --- | --- |
| Stored per device | one ID | endpoint and two keys |
| Server | HTTPS call or `firebase-admin` | `web-push`, which encrypts and signs |
| Secret | service account | service account (to read devices) **and** the VAPID private key |
| CSP | two new hosts | no change |
| API stability | in the middle of a migration (below) | W3C / IETF standard |
| Who can read the payload | Google, since the server hands FCM plain JSON | only the browser, by [RFC 8291](https://www.rfc-editor.org/rfc/rfc8291.html) |
| Later native app | same sender | separate sender |

**Lock-in is low.** The FCM-specific parts are one ID per device, one registration call and one send call. Switching would mean subscribing each device again, without a new permission prompt.

**The token API is being replaced.** This is the main thing older tutorials get wrong:

- In `@firebase/messaging` 0.13.3 both `getToken()` and `deleteToken()` carry `@deprecated`. Their replacements are `register()`, `unregister()`, `onRegistered()` and `onUnregistered()`, which use the Firebase Installation ID (FID). Source: `dist/index-public.d.ts` in the [package](https://www.npmjs.com/package/@firebase/messaging/v/0.13.3).
- In the v1 API, `Message.token` is "Deprecated: Use `fid` instead" (`build/v1.d.ts` in [`@googleapis/fcm`](https://www.npmjs.com/package/@googleapis/fcm)). `firebase-admin` 14.5.0 already accepts `fid` and `fids`.
- The two APIs must not be mixed in one app **[extract]** ([migration guide](https://firebase.google.com/docs/cloud-messaging/migrate/tokens-to-fids)). No removal date for `getToken()` was found.

## 3. Fit with our service worker and CSP

### One worker is enough

- `firebase-messaging-sw.js` is only the default. When `register()` receives `serviceWorkerRegistration`, the SDK uses that one (`updateSwReg` in `dist/esm/index.esm.js`). We would pass `await navigator.serviceWorker.ready`.
- A second worker would be harmful. The SDK would register it under its own scope, and it would have its own update cycle beside the `prompt` flow.
- Two bundles were tested in Chromium 159, each with Workbox precaching in the same file: one with `firebase/messaging/sw`, one with a hand-written handler. In both, precaching worked and an FCM-shaped data message showed a notification.

### Why a hand-written handler

The push event carries plain JSON (`event.data.json()`, with our fields under `data`), so the SDK is not needed to read it. That shape comes from the SDK source; Firebase does not document it as a contract. Reasons to prefer it:

- **Clicks.** The SDK's handler (`onNotificationClick`) focuses *any* window of our origin and does not navigate it. An open Flaner would come forward on the wrong view.
- **Configuration and size.** The worker would need the Firebase config and 16 kB more, parsed on each cold start.

The price is `pushsubscriptionchange`, which the SDK would handle for us. Without it, a changed subscription is repaired only when `register()` next refreshes, up to 7 days later. If that proves too long, the SDK can be added to the worker later without changing the server.

### Pitfall: the waiting worker

`sw.ts` waits until the user accepts the refresh toast, while navigations are `NetworkFirst`. A user can therefore run the **new page with the old worker**. If they opt in at that moment, pushes reach a worker without a `push` handler, and Chrome shows its generic "This site has been updated in the background" text or nothing useful. The opt-in must first check that the active worker supports push, for example with a message it answers, or activate the waiting worker as part of the opt-in.

### CSP

Add to `connect-src` in `packages/core/vercel.json`:

- `https://fcmregistrations.googleapis.com` (registering, refreshing, unregistering);
- `https://firebaseinstallations.googleapis.com` (creating the FID and its auth token).

Nothing else changes. The SDK is bundled, so `script-src` needs no `gstatic.com`; `worker-src 'self'` already covers `/sw.js`; a function on the same domain is covered by `'self'`. `https://play.google.com` is called only if delivery metrics export to BigQuery is switched on, which is off by default. All hosts come from the SDK source.

If the browser API key has API restrictions, it must allow the FCM Registration API and the Firebase Installations API **[extract]** ([API keys](https://firebase.google.com/docs/projects/api-keys)). Check this in both projects. Each project also needs its own Web Push key pair; the public part becomes a new `VITE_*` variable.

## 4. Payload

- **Data-only messages.** With a `notification` block the SDK displays the message itself, and `fcm_options.link` works only for such messages **[extract]** ([receive messages](https://firebase.google.com/docs/cloud-messaging/web/receive-messages)). With our own handler, data-only gives full control and one code path.
- **Language.** FCM has localization keys for Android and Apple; none exist in the `WebpushConfig` schema. The function should read `users/{uid}.language` of the recipient and build the text. The worker could translate instead, but it has no i18next and would need the user's language stored for it. Today's texts live in `packages/core/public/locales/{pl,en}/common.json` under `notifications`, contain `<b>` tags and continue after the sender's name, so they cannot be reused as they are.
- **Content.** The function should build the message from the stored notification document, never from text the caller supplies. Otherwise any signed-in user could push arbitrary text. `budget_*` types carry only an account ID, so their text stays generic.
- **Opening the right view.** Targets are declared by the MFEs and resolved at runtime (`useOpenNotification`), which a worker cannot do. Let the worker open `/?notification=<id>`, or post the ID to an open window after focusing it, and let the app resolve the target and mark the item as read. `clients.openWindow()`, `focus()` and `matchAll({ includeUncontrolled: true })` are the standard tools **[extract]** ([web.dev patterns](https://web.dev/articles/push-notifications-common-notification-patterns)).
- **Grouping and replacing.** A new notification with the same `tag` replaces the old one silently unless `renotify` is `true` **[extract]** ([web.dev behaviour](https://web.dev/articles/push-notifications-notification-behaviour)). Our IDs suit this: `{type}_{sourceId}` as the tag means a repeated invitation replaces itself. A summary such as "5 new notifications" is possible with `getNotifications()`. Replacement by tag was confirmed in the local test.
- **Icon and badge.** The badge should be about 96×96 px; Android masks it to a one-colour silhouette **[extract]** ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Notification/badge)). We have no such file, and an opaque icon would become a solid square, so `npm run icons` needs a new transparent output. The large icon can be the existing 192 px one. A count on the app icon is not available: the Badging API is missing in Chrome on Android, where the system shows its own dot instead **[extract]** ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Display_badge_on_app_icon)).
- **Priority and Doze.** For Android apps, normal priority may wait until the phone leaves Doze, while high priority is attempted at once **[extract]** ([FCM priority](https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-priority)). For the web the equivalent is the `Urgency` header, whose default is `normal` ([RFC 8030](https://www.rfc-editor.org/info/rfc8030/)). The `android` block of a message addresses native apps, so it should not be relied on here.
- **TTL.** The default, and the maximum, is four weeks. A shorter TTL, for example one day, avoids a stale invitation arriving after a holiday; the in-app list still has it.

## 5. Token (FID) lifecycle

- **Refresh.** Call `register()` at every start once permission is granted. It contacts the server only when the FID changed or 7 days have passed, but calls `onRegistered` each time. Write to Firestore only when the ID, the user or the "last seen" date (say, weekly) changed.
- **Expiry.** The documented expiry is for Android: after 270 days without activity. Firebase suggests treating about a month without contact as stale and choosing your own threshold **[extract]** ([registration management](https://firebase.google.com/docs/cloud-messaging/manage-tokens)). No separate rule for the web was found.
- **Stale IDs.** When a send returns `UNREGISTERED` (404), delete the device record. `INVALID_ARGUMENT` (400) justifies deletion only if the payload is certainly valid **[extract]** (same page). `firebase-admin` reports the first case for a FID as `INSTALLATION_ID_NOT_REGISTERED`. Deleting needs a write permission on the server, or it must be left to the client.
- **Several devices.** One FID exists per browser profile and origin, so a user has several records. Send to each and evaluate each result separately.
- **Sign-out and account switch.** The FID belongs to the browser, not to the user, and `unregister()` does not change it. If user A signs out offline and user B opts in on the same phone, both accounts can hold **the same FID**, and B would see A's notifications. Two measures:
  - `signOutUser` must delete the device record and call `unregister()` *before* `terminate(fb.firestore)`. After that point there is no way to write.
  - The data model must allow one owner per FID, for example with a top-level document keyed by the FID, or the message must carry the recipient's `uid` so that the worker can drop it when another user is signed in.
- **Permission withdrawn.** The browser must deactivate the subscription but only *may* fire an event **[extract]** ([Push API](https://www.w3.org/TR/push-api/)). So check `Notification.permission` at every start and remove the record when it is no longer `granted`. Until then the server learns of it from a failed send.

## 6. Android behaviour

- **App closed.** Push wakes the service worker without an open page **[extract]** ([web.dev](https://web.dev/push-notifications-overview)). After a *force stop* in system settings the app must be opened again first. This is documented for apps using FCM **[extract]** ([FCM for Flutter](https://firebase.google.com/docs/cloud-messaging/flutter/receive-messages)); for us the app in question would be Chrome, which is an inference.
- **App visible.** The handler should show nothing, because the Firestore listener already raises a toast. Chrome expects a visible notification for other pushes, otherwise it shows its generic text **[extract]** ([push events](https://web.dev/push-notifications-handling-messages)).
- **Chrome tab or installed app.** Both can receive push. Installing is better: Chrome removes notification permission from sites with little engagement and many notifications, but never from installed web apps **[extract]** ([Chromium blog](https://blog.chromium.org/2025/10/automatic-notification-permission.html)). An installed app also has its own entry in Android's settings, and its notification permission is asked at runtime **[extract]** ([WebAPKs](https://web.dev/articles/webapks), [Chromium architecture notes](https://chromium.googlesource.com/chromium/src/+/HEAD/components/webapps/docs/android_architecture.md)).
- **Battery savers.** Manufacturer-specific savers (Samsung, Xiaomi and others) are not covered by the sources read. Only a test on a real phone will tell.
- **Permission prompt.** Ask only after a tap on our own explanation, never on load **[extract]** ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API/Using_the_Notifications_API)). `register()` triggers the prompt itself when the permission is still `default`, so do not call it at startup in that state.
- **Denial.** `denied` means the site is blocked and the user must change it in settings; the UI can only explain how. A dismissed prompt stays `default` and may be asked again, but repeated refusals lead to quieter prompts or automatic blocking **[extract]** ([permission chip](https://developer.chrome.com/blog/permissions-chip), [quieter UI](https://blog.chromium.org/2020/01/introducing-quieter-permission-ui-for.html)). An exact number of dismissals was not confirmed.

**iOS in short.** iOS 16.4 or newer, only for an app added to the Home Screen, and the prompt only after a tap **[extract]** ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). A push that shows no notification can cost the subscription **[extract]** ([WebKit](https://webkit.org/blog/12945/meet-web-push/)), so skipping it while the app is visible is risky there. `tag`, `badge`, `actions` and `pushsubscriptionchange` are listed as unsupported in Safari on iOS ([browser-compat-data](https://github.com/mdn/browser-compat-data)). For the MVP, detect support with `isSupported()` and hide the option elsewhere.

## 7. Credentials

- **Sending:** the only permission needed is `cloudmessaging.messages.create`. The predefined role `roles/firebasecloudmessaging.admin` contains it together with topic, delivery-data and project-read permissions, so the least-privileged choice is a **custom role with that one permission**. Google's FAQ describes such roles and says that only topic operations fail with them **[extract]** ([IAM reference](https://docs.cloud.google.com/iam/docs/roles-permissions/firebasecloudmessaging), [FAQ](https://firebase.google.com/docs/cloud-messaging/troubleshooting)).
- **Reading Firestore:** `roles/datastore.viewer` is the predefined read-only role. Narrower is a custom role with `datastore.entities.get` and `datastore.entities.list`; `datastore.entities.delete` is needed only if the server removes stale devices **[extract]** ([Firestore IAM](https://firebase.google.com/docs/firestore/security/iam)).
- **What this does not protect.** These roles are granted per project, and server access bypasses `firestore.rules`. A leaked key could read the whole database. No way to limit the role to a collection was found. The function must therefore check the caller's ID token itself and confirm that `senderUid` of the notification is the caller.
- Use one service account per project (DEV and PROD), never the default Firebase Admin one.

## 8. Testing

| What | Covered by |
| --- | --- |
| Device records, rules, sign-out clean-up | Firestore and Auth emulators, as today |
| Choosing recipients, building texts, handling send errors | Unit tests with the send call mocked |
| `push` and `notificationclick` in the worker | Partly by Playwright (below) |
| FCM registration and delivery | Only a real Firebase project |
| Doze, closed app, battery savers, look of the badge | Only a real phone |

- **There is no FCM emulator.** Cloud Messaging is missing from the products listed for the Emulator Suite **[extract]** ([overview](https://firebase.google.com/docs/emulator-suite)). The v1 API has `validateOnly`, which checks a request without delivering it, but needs real credentials.
- **Playwright can deliver a push** without a push service, through the DevTools command `ServiceWorker.deliverPushMessage`, after `grantPermissions(['notifications'])`. It was tried here: in full Chromium 159 the notification appeared in `registration.getNotifications()` with the right tag. In `chrome-headless-shell` the same test returned an empty list, so such a spec needs the full Chromium. The system UI and a real tap on the notification were not tested.
- **Our E2E setup has no worker today.** It runs the dev servers, where the service worker is disabled and `bootstrap.tsx` unregisters any existing one. Push specs need a production build served by `vite preview`. The same holds for manual tests: `npm run dev` cannot show a push.
- DevTools can also send a test push by hand (Application → Service Workers → Push) **[extract]** ([Chrome DevTools](https://developer.chrome.com/docs/devtools/javascript/background-services)).

## Unverified

1. Real delivery time on an Android phone, with the app closed, in Doze and with manufacturer battery savers. This is the core promise of the map and only a prototype on a phone can confirm it.
2. That a real FCM data message has the JSON shape taken from the SDK source. The local test used a hand-made message.
3. That `Urgency: high` gives a web push the same treatment in Doze as high priority gives an app.
4. How the permission prompt and settings look for the installed app on current Android versions.
5. Whether the Android per-device limits and the 270-day expiry apply to web registrations.
6. When `getToken()` and the `token` field will be removed.
7. The `core` bundle's current headroom.
8. All claims marked **[extract]** come from search extracts of the official page, not from the full page.

## Decisions left for the grilling tickets

**#451: how a push is sent, and who may trigger it**
- FCM or plain Web Push, given the table in section 2.
- What the caller passes. Recommended: only the recipient and the notification ID; the function reads the document and checks that `senderUid` is the caller.
- How a repeated call for the same notification is prevented. A `tag` hides the repeat on the phone but does not stop the send.
- The TTL, and whether the function (with a delete permission) or the client removes stale devices.
- The two custom roles, one service account per project.

**#452: which notifications are pushed, and what they say**
- The types that send a push, and whether several at once become a summary.
- The text of each type in both languages, separate from today's in-app texts, with clipping of long names.
- What a click opens; `/?notification=<id>` resolved by the app is recommended.
- What happens to a push whose matter is settled in the app. The app or worker can close it on the same phone (`getNotifications()` and `close()`). On another phone it stays until Flaner runs there, because a push that shows nothing is not allowed.
- Confirm that nothing is shown while Flaner is visible, on Android at least.

**#453: how a user turns push on, and which devices get it**
- Where and when the opt-in appears, and whether a plain Chrome tab gets it or only the installed app.
- What the views show for `denied`, for a permission withdrawn later and for an unsupported browser, iOS included.
- How the opt-in deals with a waiting service worker (section 3).
- Where devices are stored, who may read them, and how one FID is kept to one owner.
- What happens on sign-out while offline, on account switch and on account deletion, and when a silent device counts as stale.
