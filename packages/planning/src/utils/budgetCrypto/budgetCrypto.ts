/**
 * Budget crypto (ADR 0002): Web Crypto only, no dependency.
 * - The passphrase key (PBKDF2-SHA256) and the recovery key (HKDF-SHA256) only wrap the user key.
 * - The user key encrypts the per-user documents and wraps the per-account data keys.
 * - Every ciphertext is "sealed": a random 12-byte IV followed by the AES-GCM output, bound to its
 *   document path as associated data (never the owner / members, so a shared account still decrypts).
 * - The budget identity (ADR 0003) is an ECDH P-256 key pair: the private key is stored `pkcs8`, wrapped by the user key.
 */

export const KDF_ITERATIONS = 600_000;
export const SALT_BYTES = 16;

const IV_BYTES = 12;
const RECOVERY_KEY_BYTES = 20;
// Crockford base32: no I, L, O, U, so the key reads unambiguously
const RECOVERY_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const RECOVERY_GROUP = 4;
const RECOVERY_INFO = "flaner-budget-recovery-key";

/** 12-byte IV followed by the AES-GCM ciphertext. */
export type Sealed = Uint8Array<ArrayBuffer>;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));

const gcm = (iv: Uint8Array<ArrayBuffer>, aad: string): AesGcmParams => ({
  name: "AES-GCM",
  iv,
  additionalData: encoder.encode(aad),
});

const seal = (iv: Uint8Array<ArrayBuffer>, ciphertext: ArrayBuffer): Sealed => {
  const sealed = new Uint8Array(IV_BYTES + ciphertext.byteLength);
  sealed.set(iv);
  sealed.set(new Uint8Array(ciphertext), IV_BYTES);
  return sealed;
};

// Copies, so a view on a shared / foreign buffer (Firestore `Bytes`) is always accepted by Web Crypto
const unseal = (sealed: Uint8Array) => ({
  iv: new Uint8Array(sealed.slice(0, IV_BYTES)),
  ciphertext: new Uint8Array(sealed.slice(IV_BYTES)),
});

const DATA_KEY: AesKeyGenParams = { name: "AES-GCM", length: 256 };
const DATA_KEY_USAGES: KeyUsage[] = ["encrypt", "decrypt", "wrapKey", "unwrapKey"];
const WRAPPING_KEY_USAGES: KeyUsage[] = ["wrapKey", "unwrapKey"];

export const generateSalt = () => randomBytes(SALT_BYTES);

/** A random AES-GCM key: the user key or an account's data key. Extractable, so it can be re-wrapped. */
export const generateDataKey = () => crypto.subtle.generateKey(DATA_KEY, true, DATA_KEY_USAGES);

/**
 * The same key, but non-extractable: what "Remember this device" stores in IndexedDB, so the raw user key never
 * leaves Web Crypto there. It still encrypts, decrypts and wraps account keys, but cannot be re-wrapped itself.
 */
export const nonExtractableCopy = async (key: CryptoKey): Promise<CryptoKey> =>
  crypto.subtle.importKey("raw", await crypto.subtle.exportKey("raw", key), DATA_KEY, false, DATA_KEY_USAGES);

export const derivePassphraseKey = async (
  passphrase: string,
  salt: Uint8Array,
  iterations: number = KDF_ITERATIONS,
): Promise<CryptoKey> => {
  const material = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: new Uint8Array(salt), iterations },
    material,
    DATA_KEY,
    false,
    WRAPPING_KEY_USAGES,
  );
};

/** The recovery key is high-entropy (160 bits), so HKDF is enough. Takes a key normalized by `parseRecoveryKey`. */
export const deriveRecoveryKey = async (recoveryKey: string): Promise<CryptoKey> => {
  const material = await crypto.subtle.importKey("raw", encoder.encode(recoveryKey), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: encoder.encode(RECOVERY_INFO) },
    material,
    DATA_KEY,
    false,
    WRAPPING_KEY_USAGES,
  );
};

export const wrapDataKey = async (key: CryptoKey, wrappingKey: CryptoKey, aad: string): Promise<Sealed> => {
  const iv = randomBytes(IV_BYTES);
  return seal(iv, await crypto.subtle.wrapKey("raw", key, wrappingKey, gcm(iv, aad)));
};

/** Rejects when the wrapping key or the document path is wrong. */
export const unwrapDataKey = (sealed: Uint8Array, wrappingKey: CryptoKey, aad: string): Promise<CryptoKey> => {
  const { iv, ciphertext } = unseal(sealed);
  return crypto.subtle.unwrapKey("raw", ciphertext, wrappingKey, gcm(iv, aad), DATA_KEY, true, DATA_KEY_USAGES);
};

const KEY_PAIR: EcKeyGenParams = { name: "ECDH", namedCurve: "P-256" };
const PRIVATE_KEY_USAGES: KeyUsage[] = ["deriveKey", "deriveBits"];

/** A new budget identity. The private key is extractable only so it can be wrapped once. */
export const generateKeyPair = () => crypto.subtle.generateKey(KEY_PAIR, true, PRIVATE_KEY_USAGES);

/** The raw (uncompressed, 65-byte) public key, as stored in `budget_public_keys`. */
export const exportPublicKey = async (publicKey: CryptoKey): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(await crypto.subtle.exportKey("raw", publicKey));

/** Rejects when the bytes are not a P-256 point. */
export const importPublicKey = (raw: Uint8Array): Promise<CryptoKey> =>
  crypto.subtle.importKey("raw", new Uint8Array(raw), KEY_PAIR, true, []);

export const wrapPrivateKey = async (privateKey: CryptoKey, userKey: CryptoKey, aad: string): Promise<Sealed> => {
  const iv = randomBytes(IV_BYTES);
  return seal(iv, await crypto.subtle.wrapKey("pkcs8", privateKey, userKey, gcm(iv, aad)));
};

/** Unwraps non-extractable. Rejects when the user key or the document path is wrong. */
export const unwrapPrivateKey = (sealed: Uint8Array, userKey: CryptoKey, aad: string): Promise<CryptoKey> => {
  const { iv, ciphertext } = unseal(sealed);
  return crypto.subtle.unwrapKey("pkcs8", ciphertext, userKey, gcm(iv, aad), KEY_PAIR, false, PRIVATE_KEY_USAGES);
};

const RECIPIENT_INFO = "flaner-budget-account-invitation";

/** An account key wrapped to a recipient's public key (Account invitation, ADR 0003 §4). */
export type RecipientEnvelope = {
  /** 12-byte IV ‖ AES-GCM of the raw account key, under the ECDH-derived key. */
  wrappedKey: Sealed;
  /** The sender's one-time public key, raw (65 bytes). */
  ephemeralPublicKey: Uint8Array<ArrayBuffer>;
};

// ECDH shared secret → HKDF-SHA256 → AES-GCM wrapping key
const deriveRecipientKey = async (privateKey: CryptoKey, publicKey: CryptoKey) => {
  const secret = await crypto.subtle.deriveBits({ name: "ECDH", public: publicKey }, privateKey, 256);
  const material = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: encoder.encode(RECIPIENT_INFO) },
    material,
    DATA_KEY,
    false,
    WRAPPING_KEY_USAGES,
  );
};

/** Ephemeral-static ECDH: wraps an (extractable) account key so only the holder of the recipient's private key unwraps it. */
export const wrapForRecipient = async (
  key: CryptoKey,
  recipientPublicKey: Uint8Array,
  aad: string,
): Promise<RecipientEnvelope> => {
  const ephemeral = await generateKeyPair();
  const wrappingKey = await deriveRecipientKey(ephemeral.privateKey, await importPublicKey(recipientPublicKey));
  return {
    wrappedKey: await wrapDataKey(key, wrappingKey, aad),
    ephemeralPublicKey: await exportPublicKey(ephemeral.publicKey),
  };
};

/** Rejects when the private key or the associated data is wrong. */
export const unwrapFromSender = async (
  { wrappedKey, ephemeralPublicKey }: { wrappedKey: Uint8Array; ephemeralPublicKey: Uint8Array },
  privateKey: CryptoKey,
  aad: string,
): Promise<CryptoKey> =>
  unwrapDataKey(wrappedKey, await deriveRecipientKey(privateKey, await importPublicKey(ephemeralPublicKey)), aad);

/** SHA-256 of the raw public key, in hex: what a pin stores. */
export const publicKeyFingerprint = async (raw: Uint8Array): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(raw))), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

/** A friend's published key against the user's pin: `changed` raises the Key change warning (ADR 0003 §3). */
export const keyPinStatus = (pin: string | undefined, fingerprint: string): "unpinned" | "match" | "changed" => {
  if (pin === undefined) return "unpinned";
  return pin === fingerprint ? "match" : "changed";
};

const SAFETY_CODE_INFO = "flaner-budget-safety-code";
const SAFETY_CODE_GROUPS = 4;
const SAFETY_CODE_GROUP_BYTES = 5;
const SAFETY_CODE_GROUP_DIGITS = 5;

const compareBytes = (a: Uint8Array, b: Uint8Array) => {
  const index = a.findIndex((byte, i) => byte !== b[i]);
  return index === -1 ? a.length - b.length : a[index] - (b[index] ?? -1);
};

/**
 * The Safety code of two members (ADR 0003 §3): 20 digits in 4 groups of 5, from SHA-256 over both raw public keys,
 * sorted so both sides get the same code. Each 5-byte slice of the digest gives one group.
 */
export const safetyCode = async (first: Uint8Array, second: Uint8Array): Promise<string[]> => {
  const [low, high] = [first, second].sort(compareBytes);
  const label = encoder.encode(SAFETY_CODE_INFO);
  const input = new Uint8Array(label.length + low.length + high.length);
  input.set(label);
  input.set(low, label.length);
  input.set(high, label.length + low.length);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", input));

  return Array.from({ length: SAFETY_CODE_GROUPS }, (_, group) =>
    (
      digest
        .slice(group * SAFETY_CODE_GROUP_BYTES, (group + 1) * SAFETY_CODE_GROUP_BYTES)
        .reduce((value, byte) => value * 256 + byte, 0) % 10 ** SAFETY_CODE_GROUP_DIGITS
    )
      .toString()
      .padStart(SAFETY_CODE_GROUP_DIGITS, "0"),
  );
};

export const encryptJson = async <T>(value: T, key: CryptoKey, aad: string): Promise<Sealed> => {
  const iv = randomBytes(IV_BYTES);
  return seal(iv, await crypto.subtle.encrypt(gcm(iv, aad), key, encoder.encode(JSON.stringify(value))));
};

/** Rejects when the key or the document path is wrong, or the ciphertext was changed. */
export const decryptJson = async <T>(sealed: Uint8Array, key: CryptoKey, aad: string): Promise<T> => {
  const { iv, ciphertext } = unseal(sealed);
  return JSON.parse(decoder.decode(await crypto.subtle.decrypt(gcm(iv, aad), key, ciphertext)));
};

const groupRecoveryKey = (chars: string) => chars.match(new RegExp(`.{${RECOVERY_GROUP}}`, "g"))?.join("-") ?? "";

/** A new recovery key, formatted for display: 32 base32 characters in groups of four. */
export const generateRecoveryKey = () =>
  groupRecoveryKey(
    Array.from(randomBytes(RECOVERY_KEY_BYTES), (byte) => byte.toString(2).padStart(8, "0"))
      .join("")
      .match(/.{5}/g)
      ?.map((bits) => RECOVERY_ALPHABET[parseInt(bits, 2)])
      .join("") ?? "",
  );

/**
 * Normalizes a typed recovery key to its display form, or `null` when it cannot be one.
 * Dashes, spaces and case are ignored; the look-alikes O / I / L read as 0 / 1.
 */
export const parseRecoveryKey = (input: string): string | null => {
  const chars = input.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  const length = (RECOVERY_KEY_BYTES * 8) / 5;
  if (chars.length !== length || [...chars].some((char) => !RECOVERY_ALPHABET.includes(char))) return null;
  return groupRecoveryKey(chars);
};
