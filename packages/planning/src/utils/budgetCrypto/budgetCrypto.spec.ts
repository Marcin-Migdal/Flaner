// @vitest-environment node
// Web Crypto in jsdom rejects buffers from the Node realm, so this spec runs without a DOM
import { describe, expect, it } from "vitest";
import {
  decryptJson,
  derivePassphraseKey,
  deriveRecoveryKey,
  encryptJson,
  exportPublicKey,
  generateDataKey,
  generateKeyPair,
  generateRecoveryKey,
  generateSalt,
  importPublicKey,
  keyPinStatus,
  nonExtractableCopy,
  parseRecoveryKey,
  publicKeyFingerprint,
  safetyCode,
  unwrapDataKey,
  unwrapFromSender,
  unwrapPrivateKey,
  wrapDataKey,
  wrapForRecipient,
  wrapPrivateKey,
} from "./budgetCrypto";

// Fewer PBKDF2 rounds keep the spec fast; production always uses KDF_ITERATIONS
const FAST_ITERATIONS = 1_000;

describe("budgetCrypto", () => {
  describe("JSON payloads", () => {
    it("decrypts what it encrypted with the same key and document id", async () => {
      const key = await generateDataKey();
      const payload = { name: "mBank", amounts: [12.5, -3], nested: { ok: true } };

      const sealed = await encryptJson(payload, key, "budget_accounts/acc-1");

      expect(await decryptJson(sealed, key, "budget_accounts/acc-1")).toEqual(payload);
    });

    it("never produces the same ciphertext twice (random IV)", async () => {
      const key = await generateDataKey();

      const first = await encryptJson({ name: "Cash" }, key, "doc");
      const second = await encryptJson({ name: "Cash" }, key, "doc");

      expect(first).not.toEqual(second);
    });

    it("fails with a wrong key", async () => {
      const sealed = await encryptJson({ name: "Cash" }, await generateDataKey(), "doc");

      await expect(decryptJson(sealed, await generateDataKey(), "doc")).rejects.toThrow();
    });

    it("fails with a wrong document id", async () => {
      const key = await generateDataKey();
      const sealed = await encryptJson({ name: "Cash" }, key, "budget_accounts/acc-1");

      await expect(decryptJson(sealed, key, "budget_accounts/acc-2")).rejects.toThrow();
    });
  });

  describe("key wrapping", () => {
    it("unwraps a key wrapped by the passphrase key only with the same passphrase", async () => {
      const salt = generateSalt();
      const userKey = await generateDataKey();
      const passphraseKey = await derivePassphraseKey("correct horse battery", salt, FAST_ITERATIONS);
      const wrapped = await wrapDataKey(userKey, passphraseKey, "budget_keys/u1");

      const unwrapped = await unwrapDataKey(
        wrapped,
        await derivePassphraseKey("correct horse battery", salt, FAST_ITERATIONS),
        "budget_keys/u1",
      );
      const sealed = await encryptJson({ check: 1 }, userKey, "doc");
      expect(await decryptJson(sealed, unwrapped, "doc")).toEqual({ check: 1 });

      const wrongKey = await derivePassphraseKey("wrong horse battery", salt, FAST_ITERATIONS);
      await expect(unwrapDataKey(wrapped, wrongKey, "budget_keys/u1")).rejects.toThrow();
    });

    it("unwraps with the recovery key typed without dashes and in lower case", async () => {
      const recoveryKey = generateRecoveryKey();
      const userKey = await generateDataKey();
      const wrapped = await wrapDataKey(userKey, await deriveRecoveryKey(recoveryKey), "budget_keys/u1");

      const typed = parseRecoveryKey(recoveryKey.replace(/-/g, "").toLowerCase());
      expect(typed).not.toBeNull();
      const unwrapped = await unwrapDataKey(wrapped, await deriveRecoveryKey(typed ?? ""), "budget_keys/u1");

      const sealed = await encryptJson({ check: 2 }, unwrapped, "doc");
      expect(await decryptJson(sealed, userKey, "doc")).toEqual({ check: 2 });
    });
  });

  describe("recovery key", () => {
    it("is shown in groups of four characters", () => {
      expect(generateRecoveryKey()).toMatch(/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);
    });

    it("parses regardless of dashes, spaces and case", () => {
      const key = "ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345-6789";

      expect(parseRecoveryKey(key)).toBe(key);
      expect(parseRecoveryKey(" abcdefghjkmnpqrstvwxyz0123456789 ")).toBe(key);
      expect(parseRecoveryKey("abcd efgh-jkmn pqrs tvwx yz01 2345 6789")).toBe(key);
    });

    it("rejects input of the wrong length or with unknown characters", () => {
      expect(parseRecoveryKey("ABCD-EFGH")).toBeNull();
      expect(parseRecoveryKey("ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345-678U")).toBeNull();
    });
  });

  describe("nonExtractableCopy", () => {
    it("decrypts what the original encrypted and cannot be exported", async () => {
      const key = await generateDataKey();
      const sealed = await encryptJson({ amount: 12.5 }, key, "budget_profiles/u1");

      const copy = await nonExtractableCopy(key);

      expect(await decryptJson(sealed, copy, "budget_profiles/u1")).toEqual({ amount: 12.5 });
      await expect(crypto.subtle.exportKey("raw", copy)).rejects.toThrow();
    });
  });

  describe("key pair", () => {
    const sharedBits = (privateKey: CryptoKey, publicKey: CryptoKey) =>
      crypto.subtle.deriveBits({ name: "ECDH", public: publicKey }, privateKey, 256);

    it("agrees on the same secret from both sides after the public keys travel as raw bytes", async () => {
      const alice = await generateKeyPair();
      const bob = await generateKeyPair();

      const alicePublic = await exportPublicKey(alice.publicKey);
      const bobPublic = await exportPublicKey(bob.publicKey);

      expect(alicePublic).toHaveLength(65);
      expect(await sharedBits(alice.privateKey, await importPublicKey(bobPublic))).toEqual(
        await sharedBits(bob.privateKey, await importPublicKey(alicePublic)),
      );
    });

    it("unwraps the private key non-extractable, only with the same user key and document path", async () => {
      const pair = await generateKeyPair();
      const peer = await generateKeyPair();
      const userKey = await generateDataKey();
      const wrapped = await wrapPrivateKey(pair.privateKey, userKey, "budget_keys/u1");

      const unwrapped = await unwrapPrivateKey(wrapped, await nonExtractableCopy(userKey), "budget_keys/u1");

      expect(await sharedBits(unwrapped, peer.publicKey)).toEqual(await sharedBits(pair.privateKey, peer.publicKey));
      await expect(crypto.subtle.exportKey("pkcs8", unwrapped)).rejects.toThrow();
      expect(wrapped.byteLength).toBeLessThanOrEqual(256);
      await expect(unwrapPrivateKey(wrapped, await generateDataKey(), "budget_keys/u1")).rejects.toThrow();
      await expect(unwrapPrivateKey(wrapped, userKey, "budget_keys/u2")).rejects.toThrow();
    });

    it("rejects a public key that is not a P-256 point", async () => {
      await expect(importPublicKey(new Uint8Array(65))).rejects.toThrow();
    });
  });

  describe("account key for a recipient (ephemeral-static ECDH)", () => {
    const AAD = "budget_accounts/a1:friend";

    const wrapped = async () => {
      const recipient = await generateKeyPair();
      const accountKey = await generateDataKey();
      const envelope = await wrapForRecipient(accountKey, await exportPublicKey(recipient.publicKey), AAD);
      return { recipient, accountKey, envelope };
    };

    it("unwraps the account key with the recipient's private key and the same associated data", async () => {
      const { recipient, accountKey, envelope } = await wrapped();

      const unwrapped = await unwrapFromSender(envelope, recipient.privateKey, AAD);

      expect(await crypto.subtle.exportKey("raw", unwrapped)).toEqual(await crypto.subtle.exportKey("raw", accountKey));
      expect(envelope.ephemeralPublicKey).toHaveLength(65);
      expect(envelope.wrappedKey.byteLength).toBeLessThanOrEqual(128);
    });

    it("rejects another private key", async () => {
      const { envelope } = await wrapped();
      const stranger = await generateKeyPair();

      await expect(unwrapFromSender(envelope, stranger.privateKey, AAD)).rejects.toThrow();
    });

    it("rejects other associated data (another account or invitee)", async () => {
      const { recipient, envelope } = await wrapped();

      await expect(unwrapFromSender(envelope, recipient.privateKey, "budget_accounts/a2:friend")).rejects.toThrow();
      await expect(unwrapFromSender(envelope, recipient.privateKey, "budget_accounts/a1:other")).rejects.toThrow();
    });

    it("uses a fresh ephemeral key for every wrap", async () => {
      const recipient = await exportPublicKey((await generateKeyPair()).publicKey);
      const accountKey = await generateDataKey();

      const first = await wrapForRecipient(accountKey, recipient, AAD);
      const second = await wrapForRecipient(accountKey, recipient, AAD);

      expect(first.ephemeralPublicKey).not.toEqual(second.ephemeralPublicKey);
    });
  });

  describe("publicKeyFingerprint", () => {
    it("is the SHA-256 of the raw public key in hex, stable for the same bytes", async () => {
      const raw = new Uint8Array(65).fill(7);
      raw[0] = 4;
      const expected = "ee5c8300cd173089ebd4088c09e55c00142c6ef3a91d68831b199b2d9383e595";

      expect(await publicKeyFingerprint(raw)).toBe(expected);
      expect(await publicKeyFingerprint(new Uint8Array(raw))).toBe(expected);
    });

    it("differs between key pairs", async () => {
      const first = await exportPublicKey((await generateKeyPair()).publicKey);
      const second = await exportPublicKey((await generateKeyPair()).publicKey);

      expect(await publicKeyFingerprint(first)).not.toBe(await publicKeyFingerprint(second));
    });
  });

  describe("keyPinStatus", () => {
    it("tells an unpinned friend, a matching pin and a changed key apart", () => {
      expect(keyPinStatus(undefined, "aa")).toBe("unpinned");
      expect(keyPinStatus("aa", "aa")).toBe("match");
      expect(keyPinStatus("aa", "bb")).toBe("changed");
    });
  });

  describe("safetyCode", () => {
    const publicKey = async () => exportPublicKey((await generateKeyPair()).publicKey);

    it("is 20 digits and the same on both sides", async () => {
      const [mine, theirs] = [await publicKey(), await publicKey()];
      const code = await safetyCode(mine, theirs);

      expect(code).toHaveLength(4);
      expect(code.join("")).toMatch(/^\d{20}$/);
      expect(await safetyCode(theirs, mine)).toEqual(code);
    });

    it("changes when either key changes", async () => {
      const [mine, theirs, other] = [await publicKey(), await publicKey(), await publicKey()];
      const code = await safetyCode(mine, theirs);

      expect(await safetyCode(mine, other)).not.toEqual(code);
      expect(await safetyCode(other, theirs)).not.toEqual(code);
    });

    it("is stable for the same keys, in either order", async () => {
      const first = new Uint8Array(65).fill(1);
      const second = new Uint8Array(65).fill(2);
      const code = await safetyCode(first, second);

      expect(await safetyCode(new Uint8Array(first), new Uint8Array(second))).toEqual(code);
      expect(await safetyCode(second, first)).toEqual(code);
    });
  });
});
