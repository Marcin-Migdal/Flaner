# 0004. Pushes are sent by one keyless function, and only between connected people

- Status: accepted
- Date: 2026-12-26
- Issue: #451 (map #448)

## Context
Flaner has no server code: clients and `firestore.rules` carry everything. A push cannot be sent without a server, because sending needs a Google credential that must never reach a client.

`firestore.rules` lets any signed-in user write a notification to any other user, with free-text group and event names (rule N2 in `users.md`). In an inbox that is a nuisance; a push would put the text on a stranger's lock screen. Checking who the caller is does not solve this.

Research: #449 (Vercel Function), #450 (Firebase Cloud Messaging).

## Decision
1. **Firebase Cloud Messaging** sends the pushes. All sending code sits behind one function, so changing the provider stays cheap.
2. **One Vercel Function in the `core` project** (`/api/push`). The sender's app calls it once per action, in the background, after the notifications are written.
3. **The caller passes only recipient and notification ids, never text.** The function verifies the caller's Firebase ID token, reads each notification, requires its sender to be the caller and its last write to be at most 5 minutes old by the server's clock, and takes the sender's name from their profile. Recipients are checked and sent to independently.
4. **Only connected people can push to each other:** friends, or members of a common group. The one exception is a friend request, pushed when that request is really pending. Everyone else's notifications stay in the inbox only.
5. **Group and event names may appear only in a push from a friend.** Anyone can join an open group, so other senders get a generic text.
6. **Limits:** the same notification id pushes to the same person at most once an hour (a friend request once a day); one sender gets at most 10 pushes an hour to one person and 200 a day in total. The numbers are starting estimates. What exceeds a limit stays in the inbox only. A Vercel firewall rule cuts mass calls before the function runs.
7. **No stored key.** Google trusts the Vercel project's identity (OIDC with Workload Identity Federation): PROD trusts only the production environment, DEV only preview. If a trial shows this cannot work without billing, the fallback is a service account key stored as a Vercel Secret, never as Config.
8. **The function may write to Firestore**, for the send records behind the limits (no client access) and to delete devices that FCM reports as gone.
9. **A push is best effort.** A failed call is retried once, silently, then dropped; the sender's action never fails because of it. An undelivered push expires after 24 hours. The inbox stays the source of truth.

## Considered options
- **Plain Web Push:** smaller and encrypted up to the browser, but adds a second secret (the VAPID private key) and a separate sender for a later native app.
- **A separate Vercel project:** needs CORS, a CSP change and its own pipeline, and probably does not isolate the app from a pause of the whole team.
- **Tightening rule N2 instead:** does not help enough. Anyone may create a real event or group with any name, so the source document proves nothing about consent. A friendship or a group membership does, because neither can be created without the person's own action.
- **A read-only function:** cannot enforce limits per sender.

## Consequences
- The function bypasses `firestore.rules`, and Google cannot narrow its access to single collections: a compromised function could read and change the whole database. Its checks are security code and need tests like the rules do.
- Exceeding a free Vercel limit can pause the whole team, the app included.
- Google can read the text of a push. Budget names and amounts are encrypted (ADR 0002) and never appear in one.
- An invitation from someone with no connection reaches the inbox without a push.
- Vite does not serve the function, so local development and E2E need their own answer.
