# Research #245: Which WebCrypto key pair should budget members use, and how is it checked?

- Issue: #245 (child of map #149 "Shared budget accounts")
- Date: 2026-12-03
- Background: ADR `docs/adr/0002-budget-data-encrypted-and-packed-per-month.md`, research #135 (`research/135-private-transaction-data` branch, section "Shared accounts verdict")

## Question

Which asymmetric scheme in Web Crypto (X25519, ECDH P-256 with key wrapping, RSA-OAEP) fits wrapping an account data key (AES-GCM) for another member, given browser support across Chrome, Safari (incl. iOS PWA) and Firefox? How is the private key stored wrapped by the existing user key and kept non-extractable on a remembered device? How do existing users migrate? How do proven apps let users verify another user's public key, and what does it cost in UX?

## Starting point in the code

`packages/planning/src/utils/budgetCrypto/budgetCrypto.ts` and `budgetDevice.ts` (develop, 2026-12-03):

- The user key and every account data key are AES-GCM-256 keys with usages `encrypt, decrypt, wrapKey, unwrapKey`. The user key is generated extractable.
- `wrapDataKey` / `unwrapDataKey` wrap with AES-GCM: a random 12-byte IV, AAD = document path. Unwrapped keys come back **extractable**.
- "Remember this device" stores a **non-extractable copy** of the user key in IndexedDB (`flaner-budget` / `rememberedKeys`). It keeps `wrapKey` / `unwrapKey` usages, so it can still wrap and unwrap other keys; only the user key itself cannot be exported or re-wrapped.
- `BudgetAccountDoc.wrappedKeys: Record<uid, Bytes>` already holds one wrapped copy of the account key per member; today only the owner's entry exists, wrapped by the owner's user key.
- `budget_keys/{uid}` is owner-only and holds `salt`, `iterations`, `keyId`, `passphraseWrappedKey`, `recoveryWrappedKey`. There is no key pair yet.
- No build target beyond `build.target: 'chrome89'` in the Vite configs; there is no declared browser floor.

Consequence: a member's `wrappedKeys[uid]` entry must be produced by **another** member, who does not have that member's user key. That is exactly what a per-user key pair is for (Bitwarden organisation model, research #135).

## Options

All three are in Web Crypto; none needs a dependency.

| | X25519 + HKDF + AES-GCM wrap | ECDH P-256 + HKDF + AES-GCM wrap | RSA-OAEP (3072, SHA-256) |
|---|---|---|---|
| Spec | Web Crypto now includes X25519 and Ed25519 (former "Secure Curves") [1] | Long-standing part of Web Crypto [1] | Long-standing part of Web Crypto [1] |
| Support | Chrome / Edge 133+, Firefox 130+, Safari 17.0+ and iOS Safari 17.0+; ~91% of global users [2] | Every browser Flaner can run in (Baseline "widely available") [3] | Every browser Flaner can run in |
| Wrap an AES key | `deriveBits` (ephemeral private, recipient public) then HKDF to an AES-GCM key, then `wrapKey("raw", ...)`; store the ephemeral public key (32 B) next to the sealed key | Same as X25519; ephemeral public key 65 B | One call: `wrapKey("raw", accountKey, recipientPublic, { name: "RSA-OAEP" })` |
| Key / ciphertext size | Public 32 B, wrapped entry ~92 B | Public 65 B, wrapped entry ~125 B | Public ~420 B (SPKI), wrapped entry 384 B |
| Key generation | Instant | Instant | Hundreds of ms to seconds on a phone (one-off) |
| Pitfalls | None notable; the curve has no invalid-point class to validate | Must import peer keys through `importKey` (which validates the point); otherwise fine | Older, larger, slower; still what Bitwarden [4] and 1Password use |
| Code in `budgetCrypto` | ~15 lines (seal/unseal already exist) | Same as X25519 with a different `name` / `namedCurve` | ~5 lines |

Notes:

- The ephemeral-static construction (a fresh sender key pair per wrap, as in HPKE base mode / ECIES) means the sharer never needs their own private key to share; only the recipient needs theirs to unwrap. AAD for the wrap should be the account document path plus the recipient uid, matching the existing "AAD = document path" convention, so a wrapped entry cannot be moved to another account or member.
- The ephemeral wrap does not prove who wrote it. That is acceptable: Firestore rules already decide who may write `wrappedKeys`, and the threat the key pair defends against (a party able to bypass the rules) is handled by key verification below, not by sender authentication.
- RSA-OAEP's only real advantage is one fewer step in code and universal support. X25519's support gap is browsers older than early 2025 (Chrome) / late 2024 (Firefox) / 2023 (Safari); sharing is opt-in, so a feature-detect (`generateKey({ name: "X25519" })` rejecting) can show "update your browser to share" without affecting the single-user budget.

## Storing the private key

1. **Generate** the pair with an extractable private key: `generateKey({ name: "X25519" }, true, ["deriveBits"])`. It is extractable only for the moment it is wrapped.
2. **Wrap** the private key with the user key: `wrapKey("pkcs8", privateKey, userKey, AES-GCM with AAD "budget_keys/{uid}#privateKey")`, same `seal` format as today. Store it as a new field `wrappedPrivateKey` in the owner-only `budget_keys/{uid}`.
3. **Publish** the public key (`exportKey("raw")`, 32 bytes) in a separate document readable by friends only (map #149: invitations go to friends), e.g. `budget_public_keys/{uid}` with `publicKey`, `keyId`, `createdAt`. It cannot live in `budget_keys/{uid}` because that document must stay owner-only.
4. **Unlock**: after the user key is available, `unwrapKey("pkcs8", wrappedPrivateKey, userKey, ..., { name: "X25519" }, false, ["deriveBits"])`. The result is **non-extractable** on every device, remembered or not.
5. **Remembered device**: nothing new to store. The non-extractable user key in IndexedDB keeps the `unwrapKey` usage, so the private key is unwrapped (non-extractable) from `budget_keys/{uid}` at each unlock, which already reads that document. Storing the private `CryptoKey` in IndexedDB too would save one `unwrapKey` call and add a second record to keep in sync; not worth it.
6. **Passphrase change and recovery key replacement** only re-wrap the user key, so the key pair is untouched. **Reset budget** creates a new user key, so it must also create a new key pair and public key, and members must re-share (input for the reset grilling ticket).

On iOS, a home-screen web app has its own storage and is exempt from Safari's 7-day script-writable storage cap as long as the app is used [5]; in a Safari tab a remembered device can be forgotten after 7 days without a visit, which only means one more passphrase prompt.

## Migration for existing users

No data is re-encrypted; only a key pair is added.

- **New budgets**: onboarding generates the pair together with the user key.
- **Existing budgets**: on the first unlock after the release, if `budget_keys/{uid}` has no `wrappedPrivateKey`, generate the pair, write `wrappedPrivateKey` and create `budget_public_keys/{uid}` in one batch. This works on a remembered device too, because the non-extractable user key can still `wrapKey`. Doing it at unlock (not only when the user opens sharing) lets a friend invite someone who has never opened the sharing UI.
- Rules: the owner may add `wrappedPrivateKey` once (create-only field) and create their own public key document; both are listed in the rules spec `hasOnly` lists.
- Existing accounts keep their owner's `wrappedKeys` entry (wrapped by the user key). Members' entries use the new public-key wrap, so a stored entry needs a marker of which scheme wrapped it (e.g. the presence of the ephemeral public key).

## How proven apps verify another user's public key

| App | Mechanism | UX cost |
|---|---|---|
| **Signal** | Per-conversation safety number: 60 digits (12 groups of 5), a sorted concatenation of two 30-digit per-user fingerprints, or one QR scan; key change shown in the conversation [6] | Optional, rarely done; earlier hex formats gave "false positives, false negatives, and low success rates" in user studies [6] |
| **Bitwarden** | Account fingerprint phrase: 5 words from the EFF long word list, derived by HKDF-SHA256 from the user's public key with the user id as material [7][8]; admins are told to compare it over a second channel when confirming a new organisation member [7] | One optional comparison per new member at the "Confirm" step; the confirm step itself is mandatory |
| **1Password** | No user-to-user fingerprint check; the security design admits there is no robust way to verify a recipient's key and declines to add a burden users would not complete correctly [9]. Business accounts add an Account Trust Log: a signed, hash-chained log of trusted keys that clients verify in the background after trust on first use [10] | Zero for users; the log needs server infrastructure and admin signing keys |
| **Proton** | Server serves contacts' keys; users can pin ("Trust") a contact's key in advanced PGP settings; pinned keys are signed so the server cannot swap them, and a changed key (e.g. after a password reset) must be re-trusted before sending [11] | Optional, hidden in advanced settings; a key-change prompt only for those who pinned |

Shared pattern: verification is **optional**, the default is trust-on-first-use from the server, and what actually protects users is **pinning plus a loud warning when a pinned key changes**. A transparency log (1Password) needs a server component that Flaner (Spark plan, no Cloud Functions) does not have.

## Applied to Flaner

The threat is narrow: someone who can write Firestore past the rules (a Firebase project admin, a rules bug) replaces a friend's public key and receives the account key (research #135). Proposed check:

- **Pin at share time.** When a member wraps an account key for a friend, they store the friend's public key (or its SHA-256) in their own user-key-encrypted payload. The server cannot alter a pin it cannot decrypt, and later swapping the public document back does not hide the substitution.
- **Pairwise safety code.** Both sides compute a code from SHA-256 of the two (uid, public key) pairs in sorted order, so both see the same code; the sharer uses the pinned key, the recipient their own key. Show it as 20 digits in 4 groups of 5 (~66 bits, Bitwarden's phrase is ~64 bits): digits avoid a PL/EN word list. Optional "Compare codes" dialog per member in account settings; a match marks the member "Verified" (stored in the encrypted payload).
- **Key-change warning.** If a friend's published public key no longer matches the pin (they reset their budget, or something swapped it), sharing anything new to them is blocked until the user confirms the new key, with an offer to compare codes.
- Verification does not block sharing; it is the Signal / Bitwarden level of effort, not more.

UX cost: one optional dialog per member, one warning state after a budget reset, no extra step in the default flow. The cost of the key pair itself is invisible (generated at unlock).

## Recommendation

- **X25519**, ephemeral-static: `deriveBits` + HKDF-SHA256 to an AES-GCM key, wrap the account key with AAD = account path + recipient uid. Feature-detect X25519 and gate only sharing on it ("update your browser"). ECDH P-256 is the drop-in fallback (same code, other algorithm name) if the support floor ever matters; RSA-OAEP is not worth the size and key-generation cost.
- **Private key** wrapped (`pkcs8`) by the user key in `budget_keys/{uid}.wrappedPrivateKey`, unwrapped non-extractable at every unlock; nothing new in IndexedDB. **Public key** in a friends-readable `budget_public_keys/{uid}`.
- **Migration**: generate the pair at the first unlock after release (also on remembered devices); no data re-encryption.
- **Verification**: trust on first use + pin the recipient's key in the sharer's encrypted payload + optional 20-digit pairwise safety code + blocking warning when a pinned key changes. This makes sharing safe enough at low UX cost, so the "wontfix" exit in map #149 is not needed on key-trust grounds.

## Sources

1. W3C, Web Cryptography API (Editor's Draft), sections on ECDH, X25519, RSA-OAEP: https://w3c.github.io/webcrypto/
2. Can I use, "SubtleCrypto deriveKey: X25519": https://caniuse.com/mdn-api_subtlecrypto_derivekey_x25519 (Chrome 133, Firefox 130, Safari / iOS Safari 17.0, ~90.85% global, read 2026-12-03)
3. MDN, `SubtleCrypto.deriveKey()` (Baseline widely available since January 2020; ECDH and X25519 examples): https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey
4. Bitwarden Security Whitepaper (RSA-OAEP, private key encrypted with the user symmetric key, member confirmation): https://bitwarden.com/help/bitwarden-security-white-paper/
5. WebKit blog, "Full Third-Party Cookie Blocking and More" (7-day cap, home-screen web apps): https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
6. Signal blog, "Safety number updates": https://signal.org/blog/safety-number-updates/
7. Bitwarden Help, "Account Fingerprint Phrase": https://bitwarden.com/help/fingerprint-phrase/
8. Bitwarden SDK source, `bitwarden_crypto/fingerprint.rs`: https://sdk-api-docs.bitwarden.com/src/bitwarden_crypto/fingerprint.rs.html
9. 1Password Security Design, Appendix C "Verifying public keys": https://agilebits.github.io/security-design/mitm.html
10. 1Password Support, "About the security of the 1Password Account Trust Log": https://support.1password.com/account-trust-log-security/
11. Proton Support, "Address verification" (trusted keys): https://proton.me/support/address-verification
