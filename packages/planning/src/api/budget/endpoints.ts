// Firestore rules spec: .agents/skills/firestore-rules-manager/docs/budget_*.md (keep their Write flows / Queries in sync).
// The only code touching `budget_*` collections (ADR 0002): callers get decrypted domain objects and pass the unlocked
// budget back in; encryption, document ids and transactions stay in here.
import {
  createNotification,
  getNotificationSender,
  getUnreadNotificationRefs,
  getUserProfiles,
  sourceNotificationRef,
  type NotificationType,
} from "@flaner/shared/api";
import { fb } from "@flaner/shared/firebase";
import { FirebaseError } from "firebase/app";
import { firestoreConverter } from "@flaner/shared/utils";
import {
  Bytes,
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type FirestoreError,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
  type Transaction,
  type WriteBatch,
} from "firebase/firestore";
import {
  KDF_ITERATIONS,
  decryptJson,
  derivePassphraseKey,
  deriveRecoveryKey,
  encryptJson,
  exportPublicKey,
  generateDataKey,
  generateKeyPair,
  generateSalt,
  parseRecoveryKey,
  keyPinStatus,
  publicKeyFingerprint,
  safetyCode,
  unwrapDataKey,
  unwrapFromSender,
  unwrapPrivateKey,
  wrapDataKey,
  wrapForRecipient,
  wrapPrivateKey,
} from "../../utils/budgetCrypto";
import { deleteRule, editRule, guessCategory, learnRule, type RuleSubject } from "../../utils/categorizationRules";
import {
  categoryIdsOf,
  isOneOf,
  pruneDeletedCategories,
  reassignRules,
  reassignTransaction,
  removeCategory,
  usesCategory,
} from "../../utils/categoryTree";
import { monthOfDate } from "../../utils/monthLedger";
import {
  needsGuess,
  recurringNeedsGuess,
  recurringSource,
  resolveRecurring,
  resolveTransaction,
  storeRecurring,
  storeTransaction,
  withoutMemberMonth,
  withoutMemberRecurring,
  type BudgetViewer,
  type ReadItem,
} from "../../utils/memberEntries";
import { linkRefOf, refundFits, refundRoom, splitOffsFit, splitRest } from "../../utils/splitOffs";
import {
  MATCH_WINDOW_DAYS,
  daysApart,
  newMatchesToExclude,
  recurringTransactionIds,
  rematchRecurring,
  sameRecurring,
  syncMonths,
  syncRecurringEntries,
  syncWindow,
  toMatch,
} from "../../utils/recurringTransactions";
import { recurringFromGroup } from "../../utils/recurringSuggestions";
import { endOfNextMonth, nextOccurrence, resolveRepeatEnd, shiftDay, todayDay } from "../../utils/repeatRules";
import { withImportTemplate } from "../../utils/statementImport/importTemplate";
import type {
  BudgetAccount,
  BudgetAccountChanges,
  BudgetAccountDoc,
  BudgetAccountInput,
  BudgetAccountMembers,
  BudgetSafetyCode,
  BudgetAccountPayload,
  BudgetCategoriesDoc,
  BudgetCategoryDeleteInput,
  BudgetCategoryTree,
  BudgetCategoryTreeChange,
  BudgetKeysDoc,
  BudgetLinkRef,
  BudgetMonth,
  BudgetMonthDoc,
  BudgetMonthPayload,
  BudgetPlan,
  BudgetPlanAmountInput,
  BudgetPlanDoc,
  BudgetPlanPayload,
  BudgetProfile,
  BudgetProfileDoc,
  BudgetProfilePayload,
  BudgetPublicKeyDoc,
  BudgetRefundLinkInput,
  BudgetSplitOff,
  BudgetSplitOffInput,
  BudgetSplitOffPatch,
  BudgetRule,
  BudgetRuleChanges,
  BudgetRulesDoc,
  BudgetRulesPayload,
  BudgetRecurring,
  BudgetRecurringDoc,
  BudgetRecurringData,
  BudgetRecurringDismissInput,
  BudgetImportRecurringInput,
  BudgetInvitationDoc,
  BudgetInvitationPayload,
  BudgetInviteBlock,
  BudgetInviteCandidate,
  BudgetPerson,
  BudgetPendingInvitation,
  BudgetReceivedInvitation,
  BudgetRecurringPayload,
  BudgetRecurringMatch,
  BudgetRecurringSyncInput,
  BudgetRecurringSyncResult,
  BudgetRecurringRef,
  BudgetOccurrenceLinkInput,
  BudgetTransaction,
  BudgetTransactionInput,
  BudgetTransactionRef,
  BudgetTransactionUpdate,
  CreateBudgetInput,
  ImportTemplate,
  CreatedBudget,
  LockedBudget,
  RepeatRule,
  RepeatRuleInput,
  StoredBudgetAccountDoc,
  StoredBudgetRecurring,
  StoredBudgetTransaction,
  UnlockedBudget,
} from "./types";
import { MAX_BUDGET_ACCOUNT_MEMBERS } from "./types";

// Associated data of every ciphertext: the document path (ADR 0002 — never the owner or members)
const paths = {
  keys: (uid: string) => `budget_keys/${uid}`,
  publicKey: (uid: string) => `budget_public_keys/${uid}`,
  profile: (uid: string) => `budget_profiles/${uid}`,
  categories: (uid: string) => `budget_categories/${uid}`,
  rules: (uid: string) => `budget_rules/${uid}`,
  account: (accountId: string) => `budget_accounts/${accountId}`,
  month: (accountId: string, month: BudgetMonth) => `budget_months/${accountId}_${month}`,
  plan: (uid: string, month: BudgetMonth) => `budget_plans/${uid}_${month}`,
  recurring: (accountId: string) => `budget_recurring/${accountId}`,
  invitation: (accountId: string, inviteeId: string) => `budget_invitations/${accountId}_${inviteeId}`,
};

const refs = {
  keys: (uid: string) => doc(fb.firestore, paths.keys(uid)).withConverter(firestoreConverter<BudgetKeysDoc>()),
  publicKey: (uid: string) =>
    doc(fb.firestore, paths.publicKey(uid)).withConverter(firestoreConverter<BudgetPublicKeyDoc>()),
  profile: (uid: string) => doc(fb.firestore, paths.profile(uid)).withConverter(firestoreConverter<BudgetProfileDoc>()),
  categories: (uid: string) =>
    doc(fb.firestore, paths.categories(uid)).withConverter(firestoreConverter<BudgetCategoriesDoc>()),
  rules: (uid: string) => doc(fb.firestore, paths.rules(uid)).withConverter(firestoreConverter<BudgetRulesDoc>()),
  accounts: () => collection(fb.firestore, "budget_accounts").withConverter(firestoreConverter<BudgetAccountDoc>()),
  account: (accountId: string) =>
    doc(fb.firestore, paths.account(accountId)).withConverter(firestoreConverter<BudgetAccountDoc>()),
  // Accounts as stored: possibly written before #277 (see `migrateLegacyAccounts`)
  storedAccounts: () =>
    collection(fb.firestore, "budget_accounts").withConverter(firestoreConverter<StoredBudgetAccountDoc>()),
  months: () => collection(fb.firestore, "budget_months").withConverter(firestoreConverter<BudgetMonthDoc>()),
  month: (accountId: string, month: BudgetMonth) =>
    doc(fb.firestore, paths.month(accountId, month)).withConverter(firestoreConverter<BudgetMonthDoc>()),
  plan: (uid: string, month: BudgetMonth) =>
    doc(fb.firestore, paths.plan(uid, month)).withConverter(firestoreConverter<BudgetPlanDoc>()),
  plans: () => collection(fb.firestore, "budget_plans").withConverter(firestoreConverter<BudgetPlanDoc>()),
  allRecurring: () =>
    collection(fb.firestore, "budget_recurring").withConverter(firestoreConverter<BudgetRecurringDoc>()),
  recurring: (accountId: string) =>
    doc(fb.firestore, paths.recurring(accountId)).withConverter(firestoreConverter<BudgetRecurringDoc>()),
  invitations: () =>
    collection(fb.firestore, "budget_invitations").withConverter(firestoreConverter<BudgetInvitationDoc>()),
  invitation: (accountId: string, inviteeId: string) =>
    doc(fb.firestore, paths.invitation(accountId, inviteeId)).withConverter(firestoreConverter<BudgetInvitationDoc>()),
  // The user's friend list belongs to community (`users.md`); the invite dialog only needs its ids
  friendships: (uid: string) => collection(fb.firestore, "users", uid, "friendships"),
  friendship: (uid: string, friendId: string) => doc(fb.firestore, "users", uid, "friendships", friendId),
};

/**
 * Largest encrypted month payload written (a Firestore document holds at most 1 MiB, envelope included).
 * Mirrored by the `budget_months` rules.
 */
export const MAX_MONTH_PAYLOAD_BYTES = 900_000;

const toBytes = (value: Uint8Array) => Bytes.fromUint8Array(value);

// Unwrapped account keys of an unlocked budget, kept for as long as that budget object lives (dropped on lock)
const accountKeyCache = new WeakMap<UnlockedBudget, Map<string, Promise<CryptoKey>>>();

type WrappedKeys = Pick<BudgetAccountDoc, "wrappedKeys">;

const unwrapAccountKey = ({ uid, userKey }: UnlockedBudget, accountId: string, data: WrappedKeys) => {
  const wrappedKey = data.wrappedKeys[uid];
  if (!wrappedKey) return Promise.reject(new Error("planning:errors.budget.accountKeyMissing"));
  return unwrapDataKey(wrappedKey.toUint8Array(), userKey, paths.account(accountId));
};

const cachedAccountKeys = (budget: UnlockedBudget) => {
  const keys = accountKeyCache.get(budget) ?? new Map<string, Promise<CryptoKey>>();
  accountKeyCache.set(budget, keys);
  return keys;
};

const getAccountKey = (budget: UnlockedBudget, accountId: string, data?: WrappedKeys): Promise<CryptoKey> => {
  const keys = cachedAccountKeys(budget);

  const cached = keys.get(accountId);
  if (cached) return cached;

  const key = (async () => {
    const accountData = data ?? (await getDoc(refs.account(accountId))).data();
    if (!accountData) throw new Error("planning:errors.budget.accountKeyMissing");
    return unwrapAccountKey(budget, accountId, accountData);
  })();
  // A failed unwrap is not cached, so a later call can retry
  key.catch(() => keys.delete(accountId));
  keys.set(accountId, key);
  return key;
};

/** A new account's document: its own data key wrapped by the user key, the name sealed with the account key. */
const sealNewAccount = async (
  { uid, userKey }: UnlockedBudget,
  accountId: string,
  { name, defaultCurrency }: BudgetAccountInput,
  accountKey: CryptoKey,
  now: number,
): Promise<BudgetAccountDoc> => {
  const payload: BudgetAccountPayload = { name };
  return {
    memberIds: [uid],
    ownerId: uid,
    defaultCurrency,
    wrappedKeys: { [uid]: toBytes(await wrapDataKey(accountKey, userKey, paths.account(accountId))) },
    payload: toBytes(await encryptJson(payload, accountKey, paths.account(accountId))),
    createdAt: now,
  };
};

// ---------------------------------------------------------------------------
// Keys: onboarding and unlock
// ---------------------------------------------------------------------------

/** The user's stored keys, or `null` before onboarding. */
export const getLockedBudget = async (uid: string): Promise<LockedBudget | null> => {
  const snapshot = await getDoc(refs.keys(uid));
  const data = snapshot.data();
  if (!data) return null;

  return {
    uid,
    keyId: data.keyId,
    salt: data.salt.toUint8Array(),
    iterations: data.iterations,
    passphraseWrappedKey: data.passphraseWrappedKey.toUint8Array(),
    recoveryWrappedKey: data.recoveryWrappedKey.toUint8Array(),
    wrappedPrivateKey: data.wrappedPrivateKey?.toUint8Array(),
  };
};

/** A new budget identity (ADR 0003): the private key wrapped by the user key and the public key document. */
const sealKeyPair = async (uid: string, userKey: CryptoKey, now: number) => {
  const pair = await generateKeyPair();
  const publicKeyDoc: BudgetPublicKeyDoc = { publicKey: toBytes(await exportPublicKey(pair.publicKey)), createdAt: now };
  return { wrappedPrivateKey: await wrapPrivateKey(pair.privateKey, userKey, paths.keys(uid)), publicKeyDoc };
};

/**
 * The key pair for keys written before #278: `wrappedPrivateKey` and the public key in one transaction. When another
 * device or tab got there first, its stored pair is used instead. Resolves with the private key, non-extractable.
 */
const createKeyPair = async ({ uid, keyId, userKey }: UnlockedBudget): Promise<CryptoKey> => {
  const now = Date.now();
  const { wrappedPrivateKey, publicKeyDoc } = await sealKeyPair(uid, userKey, now);
  const stored = await runTransaction(fb.firestore, async (transaction) => {
    const keys = (await transaction.get(refs.keys(uid))).data();
    if (keys?.keyId !== keyId) throw new Error("planning:errors.budget.keyChanged");
    if (keys.wrappedPrivateKey) return keys.wrappedPrivateKey.toUint8Array();
    transaction
      .update(refs.keys(uid), { wrappedPrivateKey: toBytes(wrappedPrivateKey), updatedAt: now })
      .set(refs.publicKey(uid), publicKeyDoc);
    return wrappedPrivateKey;
  });
  return unwrapPrivateKey(stored, userKey, paths.keys(uid));
};

/**
 * Finishes every unlock (passphrase, recovery key, remembered device): adds the private key, creating the key pair
 * first for keys written before #278. Never fails: without a private key the budget still opens, and the next unlock
 * tries again.
 */
export const openBudget = async (locked: LockedBudget, unlocked: UnlockedBudget): Promise<UnlockedBudget> => {
  const { uid, keyId, userKey } = unlocked;
  const privateKey = await (
    locked.wrappedPrivateKey
      ? unwrapPrivateKey(locked.wrappedPrivateKey, userKey, paths.keys(uid))
      : createKeyPair(unlocked)
  ).catch((error) => {
    reportError(error);
    return undefined;
  });
  return { uid, keyId, userKey, privateKey };
};

/**
 * Onboarding: creates the keys, the profile, the category tree and the main account in one transaction.
 * Fails with `errors.budget.alreadySetUp` when the user already has keys (e.g. onboarding finished on another device).
 */
export const createBudget = async (uid: string, input: CreateBudgetInput): Promise<CreatedBudget> => {
  const recoveryKey = parseRecoveryKey(input.recoveryKey);
  if (!recoveryKey) throw new Error("planning:errors.budget.invalidRecoveryKey");

  // All crypto runs before the transaction, so a retried transaction does not repeat 600,000 PBKDF2 rounds
  const salt = generateSalt();
  const userKey = await generateDataKey();
  const accountKey = await generateDataKey();
  const accountRef = doc(refs.accounts());
  const budget: UnlockedBudget = { uid, keyId: crypto.randomUUID(), userKey };
  const now = Date.now();
  const { wrappedPrivateKey, publicKeyDoc } = await sealKeyPair(uid, userKey, now);

  const locked: LockedBudget = {
    uid,
    keyId: budget.keyId,
    salt,
    iterations: KDF_ITERATIONS,
    passphraseWrappedKey: await wrapDataKey(
      userKey,
      await derivePassphraseKey(input.passphrase, salt),
      paths.keys(uid),
    ),
    recoveryWrappedKey: await wrapDataKey(userKey, await deriveRecoveryKey(recoveryKey), paths.keys(uid)),
    wrappedPrivateKey,
  };
  const keysDoc: BudgetKeysDoc = {
    salt: toBytes(locked.salt),
    iterations: locked.iterations,
    keyId: locked.keyId,
    passphraseWrappedKey: toBytes(locked.passphraseWrappedKey),
    recoveryWrappedKey: toBytes(locked.recoveryWrappedKey),
    wrappedPrivateKey: toBytes(wrappedPrivateKey),
    createdAt: now,
    updatedAt: now,
  };
  const profilePayload: BudgetProfilePayload = { fileAccountMappings: {} };
  const profileDoc: BudgetProfileDoc = {
    mainCurrency: input.mainCurrency,
    mainAccountId: accountRef.id,
    payload: toBytes(await encryptJson(profilePayload, userKey, paths.profile(uid))),
    createdAt: now,
    updatedAt: now,
  };
  const categoriesDoc: BudgetCategoriesDoc = {
    payload: toBytes(await encryptJson(input.categories, userKey, paths.categories(uid))),
    updatedAt: now,
  };
  const accountDoc = await sealNewAccount(
    budget,
    accountRef.id,
    { name: input.mainAccount.name, defaultCurrency: input.mainAccount.currency },
    accountKey,
    now,
  );

  await runTransaction(fb.firestore, async (transaction) => {
    if ((await transaction.get(refs.keys(uid))).exists()) {
      throw new Error("planning:errors.budget.alreadySetUp");
    }
    transaction
      .set(refs.keys(uid), keysDoc)
      .set(refs.publicKey(uid), publicKeyDoc)
      .set(refs.profile(uid), profileDoc)
      .set(refs.categories(uid), categoriesDoc)
      .set(accountRef, accountDoc);
  });

  return { ...budget, privateKey: await unwrapPrivateKey(wrappedPrivateKey, userKey, paths.keys(uid)), locked };
};

/** Fails with `errors.budget.wrongPassphrase` when the passphrase does not unwrap the user key. */
export const unlockWithPassphrase = async (locked: LockedBudget, passphrase: string): Promise<UnlockedBudget> => {
  const passphraseKey = await derivePassphraseKey(passphrase, locked.salt, locked.iterations);
  const userKey = await unwrapDataKey(locked.passphraseWrappedKey, passphraseKey, paths.keys(locked.uid)).catch(() => {
    throw new Error("planning:errors.budget.wrongPassphrase");
  });
  return openBudget(locked, { uid: locked.uid, keyId: locked.keyId, userKey });
};

/**
 * Accepts the key with or without dashes, in any case. Fails with `errors.budget.invalidRecoveryKey` when the input
 * cannot be a recovery key and with `errors.budget.wrongRecoveryKey` when it does not unwrap the user key.
 */
export const unlockWithRecoveryKey = async (locked: LockedBudget, input: string): Promise<UnlockedBudget> => {
  const recoveryKey = parseRecoveryKey(input);
  if (!recoveryKey) throw new Error("planning:errors.budget.invalidRecoveryKey");

  const userKey = await unwrapDataKey(
    locked.recoveryWrappedKey,
    await deriveRecoveryKey(recoveryKey),
    paths.keys(locked.uid),
  ).catch(() => {
    throw new Error("planning:errors.budget.wrongRecoveryKey");
  });
  return openBudget(locked, { uid: locked.uid, keyId: locked.keyId, userKey });
};

// ---------------------------------------------------------------------------
// Keys: re-wrapping (the data stays encrypted with the same user key)
// ---------------------------------------------------------------------------

type KeysRewrap = Partial<Pick<BudgetKeysDoc, "salt" | "iterations" | "passphraseWrappedKey" | "recoveryWrappedKey">>;

/**
 * Re-wraps in a transaction that fails with `errors.budget.keyChanged` when the stored user key is no longer
 * `budget`'s (the budget was reset on another device): writing it anyway would lock the new budget out.
 */
const rewrapKeys = (budget: UnlockedBudget, fields: KeysRewrap) =>
  runTransaction(fb.firestore, async (transaction) => {
    const stored = (await transaction.get(refs.keys(budget.uid))).data();
    if (stored?.keyId !== budget.keyId) throw new Error("planning:errors.budget.keyChanged");
    transaction.update(refs.keys(budget.uid), { ...fields, updatedAt: Date.now() });
  });

/** Wraps the user key by a new passphrase (new salt). Needs a budget unlocked by a passphrase or recovery key. */
export const changeBudgetPassphrase = async (budget: UnlockedBudget, passphrase: string): Promise<void> => {
  const salt = generateSalt();
  const passphraseKey = await derivePassphraseKey(passphrase, salt);
  await rewrapKeys(budget, {
    salt: toBytes(salt),
    iterations: KDF_ITERATIONS,
    passphraseWrappedKey: toBytes(await wrapDataKey(budget.userKey, passphraseKey, paths.keys(budget.uid))),
  });
};

/** Wraps the user key by a new recovery key; the old one stops working. Needs a budget unlocked by a secret. */
export const replaceRecoveryKey = async (budget: UnlockedBudget, input: string): Promise<void> => {
  const recoveryKey = parseRecoveryKey(input);
  if (!recoveryKey) throw new Error("planning:errors.budget.invalidRecoveryKey");

  const recoveryWrappedKey = await wrapDataKey(budget.userKey, await deriveRecoveryKey(recoveryKey), paths.keys(budget.uid));
  await rewrapKeys(budget, { recoveryWrappedKey: toBytes(recoveryWrappedKey) });
};

// ---------------------------------------------------------------------------
// Reset
// ---------------------------------------------------------------------------

/**
 * Every budget collection Reset budget empties, and how a user's documents are found in it: `docId` (one document
 * per user, id == uid), `memberIds` (`array-contains uid`) or `ownerId` (`== uid`). A ticket that adds a budget collection adds it here.
 * `budget_keys` and `budget_public_keys` are not listed: they are always deleted last, together.
 */
const RESET_COLLECTIONS: { name: string; owner: "docId" | "memberIds" | "ownerId" }[] = [
  { name: "budget_profiles", owner: "docId" },
  { name: "budget_categories", owner: "docId" },
  { name: "budget_rules", owner: "docId" },
  { name: "budget_months", owner: "memberIds" },
  { name: "budget_accounts", owner: "memberIds" },
  { name: "budget_plans", owner: "ownerId" },
  { name: "budget_recurring", owner: "memberIds" },
];

// Firestore's limit of writes per batch
const BATCH_LIMIT = 500;

const deleteInBatches = async (toDelete: DocumentReference[]) => {
  for (let start = 0; start < toDelete.length; start += BATCH_LIMIT) {
    const batch = writeBatch(fb.firestore);
    toDelete.slice(start, start + BATCH_LIMIT).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
};

/**
 * The user's pending invitations, received and on the accounts they own (sent), with the invitees' unread
 * notifications of them; nobody is notified (ADR 0003 §8). Runs before any account changes hands.
 */
const deleteOwnInvitations = async (uid: string, accounts: QueryDocumentSnapshot<StoredBudgetAccountDoc>[]) => {
  const [received, ...sent] = await Promise.all([
    getDocs(receivedInvitationsQuery(uid)),
    ...accounts.filter((account) => account.data().ownerId === uid).map(({ id }) => getDocs(accountInvitationsQuery(id))),
  ]);
  const invitations = [received, ...sent].flatMap(({ docs }) => docs);
  const unread = await getUnreadNotificationRefs(
    invitations.map((invitation) => {
      const { inviteeId, accountId } = invitation.data();
      return sourceNotificationRef(inviteeId, "budget_invitation", accountId);
    }),
  );
  await deleteInBatches([...invitations.map(({ ref }) => ref), ...unread]);
};

/**
 * Reset budget: the user's pending invitations go; the user leaves every shared account (an owner's passes to the
 * earliest-joined Co-owner, ADR 0003 §8): unlocked (`budget` given) with their entries stripped, locked marked as
 * departed for the next member to unlock; then every budget document of the user left is deleted, after which the
 * Budget shows onboarding again. The keys and the public key go in a last batch of their own, so a reset that fails
 * half-way leaves the budget locked, not half set up, and can be run again.
 */
export const resetBudget = async (uid: string, budget: UnlockedBudget | null = null): Promise<void> => {
  const accounts = (await getDocs(query(refs.storedAccounts(), where("memberIds", "array-contains", uid)))).docs;
  await deleteOwnInvitations(uid, accounts);
  for (const account of accounts.filter((shared) => shared.data().memberIds.length > 1)) {
    await dropMember(uid, budget, account.id, account.data(), uid, "budget_member_left");
  }

  const owned = await Promise.all(
    RESET_COLLECTIONS.map(async ({ name, owner }): Promise<DocumentReference[]> => {
      if (owner === "docId") return [doc(fb.firestore, name, uid)];
      const ownerFilter = owner === "memberIds" ? where("memberIds", "array-contains", uid) : where("ownerId", "==", uid);
      const snapshot = await getDocs(query(collection(fb.firestore, name), ownerFilter));
      return snapshot.docs.map((ownedDoc) => ownedDoc.ref);
    }),
  );
  await deleteInBatches(owned.flat());
  await writeBatch(fb.firestore).delete(refs.publicKey(uid)).delete(refs.keys(uid)).commit();
};

/** How many shared accounts a reset would leave; readable while locked (the names are not). */
export const countSharedBudgetAccounts = async (uid: string): Promise<number> =>
  (await getDocs(query(refs.storedAccounts(), where("memberIds", "array-contains", uid)))).docs.filter(
    (account) => account.data().memberIds.length > 1,
  ).length;

// ---------------------------------------------------------------------------
// Profile, categories, accounts
// ---------------------------------------------------------------------------

/** The profile's encrypted payload with `changes` applied: every field not changed is kept as stored. */
const profilePayloadBytes = async (
  { uid, userKey }: UnlockedBudget,
  { mainCurrency: _currency, mainAccountId: _mainAccount, ...stored }: BudgetProfile,
  changes: Partial<BudgetProfilePayload>,
) => {
  const profilePayload: BudgetProfilePayload = { ...stored, ...changes };
  return toBytes(await encryptJson(profilePayload, userKey, paths.profile(uid)));
};

const decryptProfile = async ({ uid, userKey }: UnlockedBudget, data: BudgetProfileDoc): Promise<BudgetProfile> => {
  const payload = await decryptJson<BudgetProfilePayload>(data.payload.toUint8Array(), userKey, paths.profile(uid));
  return { mainCurrency: data.mainCurrency, mainAccountId: data.mainAccountId, ...payload };
};

export const getBudgetProfile = async (budget: UnlockedBudget): Promise<BudgetProfile | null> => {
  const data = (await getDoc(refs.profile(budget.uid))).data();
  return data ? decryptProfile(budget, data) : null;
};

const decryptCategories = ({ uid, userKey }: UnlockedBudget, data: BudgetCategoriesDoc) =>
  decryptJson<BudgetCategoryTree>(data.payload.toUint8Array(), userKey, paths.categories(uid));

export const getBudgetCategories = async (budget: UnlockedBudget): Promise<BudgetCategoryTree | null> => {
  const data = (await getDoc(refs.categories(budget.uid))).data();
  return data ? decryptCategories(budget, data) : null;
};

/**
 * Moves accounts written before #277 to the shared-accounts envelope in one transaction: `ownerId` set to their single
 * member, and the account's `hidden` flag moved into the encrypted profile's `hiddenAccountIds` (hiding is per member).
 * Runs at the first account read after unlock; returns the hidden account ids.
 */
const migrateLegacyAccounts = (budget: UnlockedBudget, accountIds: string[]): Promise<string[] | undefined> =>
  runTransaction(fb.firestore, async (transaction) => {
    const profileData = (await transaction.get(refs.profile(budget.uid))).data();
    const accounts = await Promise.all(
      accountIds.map(async (accountId) => {
        const ref = doc(refs.storedAccounts(), accountId);
        return { ref, data: (await transaction.get(ref)).data() };
      }),
    );
    // Without a profile the hidden flags would have nowhere to go: the accounts stay as they are
    if (!profileData) return undefined;
    const profile = await decryptProfile(budget, profileData);
    const hiddenAccountIds = profile.hiddenAccountIds ?? [];
    const newlyHidden = accounts.flatMap(({ ref, data }) =>
      data?.hidden && !hiddenAccountIds.includes(ref.id) ? [ref.id] : [],
    );

    accounts.forEach(({ ref, data }) => {
      if (data) transaction.update(ref, { ownerId: data.ownerId ?? budget.uid, hidden: deleteField() });
    });
    if (newlyHidden.length > 0) {
      transaction.update(refs.profile(budget.uid), {
        payload: await profilePayloadBytes(budget, profile, { hiddenAccountIds: [...hiddenAccountIds, ...newlyHidden] }),
        updatedAt: Date.now(),
      });
    }
    return [...hiddenAccountIds, ...newlyHidden];
  });

/** The user's accounts, oldest first; `hidden` comes from the user's profile. */
export const getBudgetAccounts = async (budget: UnlockedBudget): Promise<BudgetAccount[]> => {
  const { uid } = budget;
  const [snapshot, profile] = await Promise.all([
    getDocs(query(refs.storedAccounts(), where("memberIds", "array-contains", uid))),
    getBudgetProfile(budget),
  ]);
  const legacyIds = snapshot.docs
    .filter((accountDoc) => {
      const { ownerId, hidden } = accountDoc.data();
      return ownerId === undefined || hidden !== undefined;
    })
    .map((accountDoc) => accountDoc.id);
  const hiddenAccountIds = new Set(
    legacyIds.length > 0 ? await migrateLegacyAccounts(budget, legacyIds) : profile?.hiddenAccountIds,
  );

  // One profile query for the members of every shared account; a private account needs none
  const sharedMemberIds = snapshot.docs
    .map((accountDoc) => accountDoc.data().memberIds)
    .filter((memberIds) => memberIds.length > 1)
    .flat();
  const profiles =
    sharedMemberIds.length > 0 ? await profilesOf([...new Set(sharedMemberIds)]) : new Map<string, BudgetPerson>();

  const accounts = await Promise.all(
    snapshot.docs.map(async (accountDoc) => {
      const data = accountDoc.data();
      const shared = data.memberIds.length > 1;
      const path = paths.account(accountDoc.id);
      const accountKey = await getAccountKey(budget, accountDoc.id, data);
      const { name } = await decryptJson<BudgetAccountPayload>(data.payload.toUint8Array(), accountKey, path);
      return {
        id: accountDoc.id,
        name,
        defaultCurrency: data.defaultCurrency,
        hidden: hiddenAccountIds.has(accountDoc.id),
        shared,
        ownerId: data.ownerId ?? uid,
        members: shared ? data.memberIds.map((memberId) => personOf(profiles, memberId)) : [],
        createdAt: data.createdAt,
      };
    }),
  );

  // A shared account the user left or was removed from leaves per-member settings behind: cleared once seen, never
  // from the offline cache (it may not hold every account)
  if (profile && legacyIds.length === 0 && !snapshot.metadata.fromCache) await forgetLostAccounts(budget, profile, new Set(accounts.map(({ id }) => id)));
  if (!snapshot.metadata.fromCache) {
    // Not fatal: the accounts still list, and the next read tries again
    await Promise.all(
      snapshot.docs
        .filter((accountDoc) => accountDoc.data().departedMemberIds?.length)
        .map((accountDoc) => clearDepartedMembers(budget, accountDoc.id, accountDoc.data()).catch(reportError)),
    );
  }
  return accounts.sort((a, b) => a.createdAt - b.createdAt);
};

/**
 * Drops accounts the user no longer belongs to (they left, or were removed by the owner) from the hidden accounts and
 * the remembered file mappings; writes nothing when none is stale. A lost main account stays: the Budget asks for a
 * new one (ADR 0003 §7).
 */
const forgetLostAccounts = async (budget: UnlockedBudget, profile: BudgetProfile, accountIds: Set<string>) => {
  const hiddenAccountIds = profile.hiddenAccountIds?.filter((id) => accountIds.has(id));
  const fileAccountMappings = Object.fromEntries(
    Object.entries(profile.fileAccountMappings).filter(([, mappedId]) => mappedId === null || accountIds.has(mappedId)),
  );
  if (
    hiddenAccountIds?.length === profile.hiddenAccountIds?.length &&
    Object.keys(fileAccountMappings).length === Object.keys(profile.fileAccountMappings).length
  ) {
    return;
  }
  await updateDoc(refs.profile(budget.uid), {
    payload: await profilePayloadBytes(budget, profile, { hiddenAccountIds, fileAccountMappings }),
    updatedAt: Date.now(),
  });
};

// ---------------------------------------------------------------------------
// Account management (Settings → Accounts & security)
// ---------------------------------------------------------------------------

/** Month documents of one account; a month exists only while it holds a transaction. */
const accountMonthsQuery = (uid: string, accountId: string) =>
  query(refs.months(), where("memberIds", "array-contains", uid), where("accountId", "==", accountId));

const hasTransactions = async (uid: string, accountId: string) =>
  !(await getDocs(query(accountMonthsQuery(uid, accountId), limit(1)))).empty;

/** Which of the given accounts hold at least one transaction (one single-document query per account). */
export const getBudgetAccountsWithTransactions = async (
  { uid }: UnlockedBudget,
  accountIds: string[],
): Promise<string[]> => {
  const used = await Promise.all(accountIds.map((accountId) => hasTransactions(uid, accountId)));
  return accountIds.filter((_, index) => used[index]);
};

/** How many transactions an account holds (decrypts all its months; for the delete confirmation). */
export const countBudgetAccountTransactions = async (budget: UnlockedBudget, accountId: string): Promise<number> => {
  const snapshot = await getDocs(accountMonthsQuery(budget.uid, accountId));
  const accountKey = await getAccountKey(budget, accountId);
  const counts = await Promise.all(
    snapshot.docs.map(async (monthDoc) => {
      const { month, payload } = monthDoc.data();
      const { transactions } = await decryptJson<BudgetMonthPayload>(
        payload.toUint8Array(),
        accountKey,
        paths.month(accountId, month),
      );
      return transactions.length;
    }),
  );
  return counts.reduce((sum, count) => sum + count, 0);
};

export const addBudgetAccount = async (budget: UnlockedBudget, input: BudgetAccountInput): Promise<BudgetAccount> => {
  const accountRef = doc(refs.accounts());
  const accountKey = await generateDataKey();
  const createdAt = Date.now();

  await setDoc(accountRef, await sealNewAccount(budget, accountRef.id, input, accountKey, createdAt));
  cachedAccountKeys(budget).set(accountRef.id, Promise.resolve(accountKey));
  return { id: accountRef.id, ...input, hidden: false, shared: false, ownerId: budget.uid, members: [], createdAt };
};

/**
 * Renames, re-currencies or hides / shows an account (hiding is stored in the user's profile). Fails with `errors.budget.accountHasTransactions` when the
 * currency changes on an account with transactions and with `errors.budget.mainAccountLocked` when hiding the main
 * account.
 */
export const updateBudgetAccount = async (
  budget: UnlockedBudget,
  accountId: string,
  { name, defaultCurrency, hidden }: BudgetAccountChanges,
): Promise<void> => {
  // Queries cannot run inside a transaction: checked just before it
  const currencyLocked = defaultCurrency !== undefined && (await hasTransactions(budget.uid, accountId));
  const payload =
    name === undefined
      ? undefined
      : toBytes(
          await encryptJson<BudgetAccountPayload>(
            { name },
            await getAccountKey(budget, accountId),
            paths.account(accountId),
          ),
        );

  await runTransaction(fb.firestore, async (transaction) => {
    const profileData = (await transaction.get(refs.profile(budget.uid))).data();
    const account = (await transaction.get(refs.account(accountId))).data();
    if (!account) throw new Error("planning:errors.budget.accountNotFound");
    if (hidden && profileData?.mainAccountId === accountId) throw new Error("planning:errors.budget.mainAccountLocked");
    if (currencyLocked && defaultCurrency !== account.defaultCurrency) {
      throw new Error("planning:errors.budget.accountHasTransactions");
    }

    if (defaultCurrency !== undefined || payload) {
      transaction.update(refs.account(accountId), {
        ...(defaultCurrency !== undefined && { defaultCurrency }),
        ...(payload && { payload }),
      });
    }
    if (hidden !== undefined && profileData) {
      const profile = await decryptProfile(budget, profileData);
      const others = (profile.hiddenAccountIds ?? []).filter((id) => id !== accountId);
      transaction.update(refs.profile(budget.uid), {
        payload: await profilePayloadBytes(budget, profile, { hiddenAccountIds: hidden ? [...others, accountId] : others }),
        updatedAt: Date.now(),
      });
    }
  });
};

/** Makes the account the main one (preselected for new and imported transactions). A hidden account cannot be main. */
export const setMainBudgetAccount = async (budget: UnlockedBudget, accountId: string): Promise<void> => {
  await runTransaction(fb.firestore, async (transaction) => {
    const account = (await transaction.get(refs.account(accountId))).data();
    const profileData = (await transaction.get(refs.profile(budget.uid))).data();
    if (!account) throw new Error("planning:errors.budget.accountNotFound");
    const profile = profileData && (await decryptProfile(budget, profileData));
    if (profile?.hiddenAccountIds?.includes(accountId)) {
      throw new Error("planning:errors.budget.hiddenAccountCannotBeMain");
    }
    transaction.update(refs.profile(budget.uid), { mainAccountId: accountId, updatedAt: Date.now() });
  });
};

/**
 * Changes the main currency; fails with `errors.budget.mainCurrencyLocked` once any transaction exists or while the
 * user shares an account (every member of a shared account uses the same main currency).
 */
export const setBudgetMainCurrency = async ({ uid }: UnlockedBudget, mainCurrency: string): Promise<void> => {
  const [anyMonth, accounts] = await Promise.all([
    getDocs(query(refs.months(), where("memberIds", "array-contains", uid), limit(1))),
    getDocs(query(refs.storedAccounts(), where("memberIds", "array-contains", uid))),
  ]);
  const sharesAccount = accounts.docs.some((accountDoc) => accountDoc.data().memberIds.length > 1);
  if (!anyMonth.empty || sharesAccount) throw new Error("planning:errors.budget.mainCurrencyLocked");
  await updateDoc(refs.profile(uid), { mainCurrency, updatedAt: Date.now() });
};

/**
 * Deletes an account with every document that belongs to it (its months and its recurring transactions) and forgets
 * it in the remembered bank-file mappings and the hidden accounts. Refunds linked across accounts are unlinked first: the other side, in
 * another account, is restored (its refund split-off removed, or its refund counted again). The main account is never
 * deleted (`errors.budget.mainAccountLocked`); only the Account owner deletes (`errors.budget.notAccountOwner`), a shared
 * account for every member, each other member notified (`budget_account_deleted`) in the batch that deletes the account.
 * Batches of 500 with the account in the last one, so a cascade that fails half-way leaves the account listed and can be
 * run again.
 */
export const deleteBudgetAccount = async (budget: UnlockedBudget, accountId: string): Promise<void> => {
  const { uid } = budget;
  const [profile, account, sender] = await Promise.all([
    getBudgetProfile(budget),
    readAccount(accountId),
    getNotificationSender(uid),
  ]);
  if (!profile || profile.mainAccountId === accountId) throw new Error("planning:errors.budget.mainAccountLocked");
  if (account.ownerId !== uid) throw new Error("planning:errors.budget.notAccountOwner");

  const months = await getDocs(accountMonthsQuery(uid, accountId));
  const accountKey = await getAccountKey(budget, accountId);
  const stored = await Promise.all(
    months.docs.map(async (monthDoc) => {
      const { month, payload } = monthDoc.data();
      const { transactions } = await decryptJson<BudgetMonthPayload>(
        payload.toUint8Array(),
        accountKey,
        paths.month(accountId, month),
      );
      return transactions;
    }),
  );
  const outward = stored.flat().flatMap(linksOf).filter(({ target }) => target.accountId !== accountId);
  if (outward.length > 0) {
    await runTransaction(fb.firestore, async (transaction) => {
      const linked = await readMonths(transaction, budget, outward.map(({ target }) => linkSlot(target)));
      outward.forEach((link) => detach(linked, link));
      await writeMonths(transaction, budget, linked);
    });
  }

  for (let start = 0; start < months.docs.length; start += BATCH_LIMIT) {
    const batch = writeBatch(fb.firestore);
    months.docs.slice(start, start + BATCH_LIMIT).forEach((monthDoc) => batch.delete(monthDoc.ref));
    await batch.commit();
  }

  const fileAccountMappings = Object.fromEntries(
    Object.entries(profile.fileAccountMappings).filter(([, mappedId]) => mappedId !== accountId),
  );
  const hiddenAccountIds = profile.hiddenAccountIds?.filter((id) => id !== accountId);
  const invitations = await getDocs(accountInvitationsQuery(accountId));
  // The invitees' unread invitation notifications go with the invitations; read ones stay
  const unread = await getUnreadNotificationRefs(
    invitations.docs.map((invitation) => sourceNotificationRef(invitation.data().inviteeId, "budget_invitation", accountId)),
  );
  const batch = writeBatch(fb.firestore).delete(refs.account(accountId));
  invitations.docs.forEach((invitation) => batch.delete(invitation.ref));
  // The resolver rule reads the account with `get()`, which sees it as before this batch
  unread.forEach((ref) => batch.delete(ref));
  // Deleted for every member (ADR 0003): each other member is told in the batch that deletes the account
  account.memberIds
    .filter((memberId) => memberId !== uid)
    .forEach((memberId) => {
      const notification = createNotification(memberId, sender, { type: "budget_account_deleted", budgetAccountId: accountId });
      batch.set(notification.ref, notification.data);
    });
  // Deleting a missing document is denied by the rules: only an existing recurring document goes
  if ((await getDoc(refs.recurring(accountId))).exists()) batch.delete(refs.recurring(accountId));
  if (
    Object.keys(fileAccountMappings).length !== Object.keys(profile.fileAccountMappings).length ||
    hiddenAccountIds?.length !== profile.hiddenAccountIds?.length
  ) {
    batch.update(refs.profile(uid), {
      payload: await profilePayloadBytes(budget, profile, { fileAccountMappings, hiddenAccountIds }),
      updatedAt: Date.now(),
    });
  }
  await batch.commit();
  cachedAccountKeys(budget).delete(accountId);
};

// ---------------------------------------------------------------------------
// Account invitations (ADR 0003 §4): the owner invites a friend, members see who is pending
// ---------------------------------------------------------------------------

/** Pending invitations of one account (members may list them, rules I2). */
const accountInvitationsQuery = (accountId: string) => query(refs.invitations(), where("accountId", "==", accountId));

// Associated data of the account key wrapped for an invitee: the account path + the invitee uid
const invitationKeyAad = (accountId: string, inviteeId: string) => `${paths.account(accountId)}/${inviteeId}`;

const personOf = (profiles: Map<string, BudgetPerson>, uid: string): BudgetPerson =>
  profiles.get(uid) ?? { uid, username: "" };

const profilesOf = async (uids: string[]) =>
  new Map((await getUserProfiles(uids)).map(({ uid, username, avatarUrl }) => [uid, { uid, username, avatarUrl }]));

/** Why `inviteeId` cannot be invited to an account with these members and pending invitees (`null`: they can). */
const inviteBlock = (
  inviteeId: string,
  memberIds: string[],
  pendingIds: string[],
  hasPublicKey: boolean,
): BudgetInviteBlock => {
  if (memberIds.includes(inviteeId)) return "member";
  if (pendingIds.includes(inviteeId)) return "invited";
  if (!hasPublicKey) return "noBudget";
  if (memberIds.length + pendingIds.length >= MAX_BUDGET_ACCOUNT_MEMBERS) return "full";
  return null;
};

const readAccount = async (accountId: string) => {
  const account = (await getDoc(refs.account(accountId))).data();
  if (!account) throw new Error("planning:errors.budget.accountNotFound");
  return account;
};

const pendingInvitations = async (accountId: string) =>
  (await getDocs(accountInvitationsQuery(accountId))).docs.map((invitation) => invitation.data());

/** An account's members (join order) and pending invitations (oldest first), with their profiles. */
export const getBudgetAccountMembers = async (_budget: UnlockedBudget, accountId: string): Promise<BudgetAccountMembers> => {
  const [account, pending] = await Promise.all([readAccount(accountId), pendingInvitations(accountId)]);
  pending.sort((a, b) => a.createdAt - b.createdAt);
  const profiles = await profilesOf([...account.memberIds, ...pending.map(({ inviteeId }) => inviteeId)]);
  return {
    ownerId: account.ownerId,
    members: account.memberIds.map((uid) => personOf(profiles, uid)),
    invitations: pending.map(({ inviteeId, createdAt }) => ({ ...personOf(profiles, inviteeId), createdAt })),
  };
};

/**
 * The user's friends (with a profile) for the invite dialog, by name, each with why they cannot be invited: already a
 * member or invited, no budget identity (public key) yet, or the account full (members + pending invitations).
 */
export const getBudgetInviteCandidates = async (
  { uid }: UnlockedBudget,
  accountId: string,
): Promise<BudgetInviteCandidate[]> => {
  const [friendships, account, pending] = await Promise.all([
    getDocs(refs.friendships(uid)),
    readAccount(accountId),
    pendingInvitations(accountId),
  ]);
  const friendIds = friendships.docs.map((friendship) => friendship.id);
  const pendingIds = pending.map(({ inviteeId }) => inviteeId);
  const [profiles, withKey] = await Promise.all([
    getUserProfiles(friendIds),
    // A friend whose key cannot be read (they removed the friendship meanwhile) reads as having none
    Promise.all(friendIds.map((friendId) => getDoc(refs.publicKey(friendId)).then((key) => key.exists(), () => false))),
  ]);
  const hasKey = new Set(friendIds.filter((_, index) => withKey[index]));

  return profiles
    .map(({ uid: friendId, username, avatarUrl }) => ({
      uid: friendId,
      username,
      avatarUrl,
      blocked: inviteBlock(friendId, account.memberIds, pendingIds, hasKey.has(friendId)),
    }))
    .sort((a, b) => a.username.localeCompare(b.username));
};

/** Thrown by `inviteToBudgetAccount` when the friend's published key differs from the pin (Key change warning). */
export const PUBLIC_KEY_CHANGED_ERROR = "planning:errors.budget.publicKeyChanged";

/**
 * Invites a friend to an account the user owns (ADR 0003 §4): pins the friend's public key on the first share (trust
 * on first use), wraps the account key to it and creates the invitation with the friend's notification (which never
 * names the account) in one batch. Fails with `errors.budget.notAccountOwner`, `errors.budget.inviteBlocked.<reason>`
 * (`notFriend`, `noBudget`, `member`, `invited`, `full`) or `errors.budget.publicKeyChanged` (the published key
 * differs from the pin: the Key change warning). With `trustedFingerprint` (the user confirmed the warning for the key
 * whose Safety code they saw) that key replaces the pin in the same batch; a key changed again meanwhile still fails.
 */
export const inviteToBudgetAccount = async (
  budget: UnlockedBudget,
  accountId: string,
  inviteeId: string,
  { trustedFingerprint }: { trustedFingerprint?: string } = {},
): Promise<void> => {
  const { uid } = budget;
  const blocked = (reason: NonNullable<BudgetInviteBlock> | "notFriend") =>
    new Error(`planning:errors.budget.inviteBlocked.${reason}`);

  const [account, pending, friendship, profile] = await Promise.all([
    readAccount(accountId),
    pendingInvitations(accountId),
    getDoc(refs.friendship(uid, inviteeId)),
    getBudgetProfile(budget),
  ]);
  if (account.ownerId !== uid) throw new Error("planning:errors.budget.notAccountOwner");
  if (!friendship.exists()) throw blocked("notFriend");
  if (!profile) throw new Error("planning:errors.budget.profileMissing");
  const publicKey = (await getDoc(refs.publicKey(inviteeId))).data()?.publicKey.toUint8Array();
  const block = inviteBlock(
    inviteeId,
    account.memberIds,
    pending.map(({ inviteeId: pendingId }) => pendingId),
    publicKey !== undefined,
  );
  if (block || !publicKey) throw blocked(block ?? "noBudget");

  const fingerprint = await publicKeyFingerprint(publicKey);
  const pins = profile.publicKeyPins ?? {};
  const pin = keyPinStatus(pins[inviteeId], fingerprint);
  if (pin === "changed" && trustedFingerprint !== fingerprint) throw new Error(PUBLIC_KEY_CHANGED_ERROR);

  const accountKey = await getAccountKey(budget, accountId, account);
  const { name } = await decryptJson<BudgetAccountPayload>(account.payload.toUint8Array(), accountKey, paths.account(accountId));
  const invitationPayload: BudgetInvitationPayload = {
    name,
    defaultCurrency: account.defaultCurrency,
    mainCurrency: profile.mainCurrency,
    memberIds: account.memberIds,
  };
  const { wrappedKey, ephemeralPublicKey } = await wrapForRecipient(
    accountKey,
    publicKey,
    invitationKeyAad(accountId, inviteeId),
  );
  const invitation: BudgetInvitationDoc = {
    accountId,
    inviterId: uid,
    inviteeId,
    wrappedAccountKey: toBytes(wrappedKey),
    ephemeralPublicKey: toBytes(ephemeralPublicKey),
    payload: toBytes(await encryptJson(invitationPayload, accountKey, paths.invitation(accountId, inviteeId))),
    createdAt: Date.now(),
  };
  const notification = createNotification(inviteeId, await getNotificationSender(uid), {
    type: "budget_invitation",
    sourceId: accountId,
    budgetAccountId: accountId,
  });

  const batch = writeBatch(fb.firestore)
    .set(refs.invitation(accountId, inviteeId), invitation)
    .set(notification.ref, notification.data);
  if (pin !== "match") {
    batch.update(refs.profile(uid), {
      payload: await profilePayloadBytes(budget, profile, { publicKeyPins: { ...pins, [inviteeId]: fingerprint } }),
      updatedAt: Date.now(),
    });
  }
  await batch.commit();
};

/**
 * The Safety code of the user and another member or friend (ADR 0003 §3), from both published public keys, with the
 * fingerprint of the other's key (what trusting it after the Key change warning pins); `null` when either key cannot
 * be read (no budget identity, or the other side is no longer a friend: PK1).
 */
export const getBudgetSafetyCode = async ({ uid }: UnlockedBudget, otherId: string): Promise<BudgetSafetyCode | null> => {
  const [mine, theirs] = await Promise.all(
    [uid, otherId].map((id) =>
      getDoc(refs.publicKey(id)).then(
        (key) => key.data()?.publicKey.toUint8Array(),
        (error) => {
          if (error instanceof FirebaseError && error.code === "permission-denied") return undefined;
          throw error;
        },
      ),
    ),
  );
  if (!mine || !theirs) return null;
  return { groups: await safetyCode(mine, theirs), fingerprint: await publicKeyFingerprint(theirs) };
};

/** Cancels a pending invitation (account owner): the invitation and the invitee's notification, while unread, go. */
export const cancelBudgetInvitation = async (_budget: UnlockedBudget, accountId: string, inviteeId: string): Promise<void> => {
  // Already answered (the member list was stale): nothing to cancel, and deleting the missing doc is denied (I4 reads it)
  const pending = await getDocs(
    query(refs.invitations(), where("accountId", "==", accountId), where("inviteeId", "==", inviteeId)),
  );
  if (pending.empty) return;
  const unread = await getUnreadNotificationRefs([sourceNotificationRef(inviteeId, "budget_invitation", accountId)]);
  const batch = writeBatch(fb.firestore).delete(refs.invitation(accountId, inviteeId));
  unread.forEach((ref) => batch.delete(ref));
  await batch.commit();
};

// ---------------------------------------------------------------------------
// Received invitations (ADR 0003 §4): the invitee opens, accepts or rejects them
// ---------------------------------------------------------------------------

/** Pending invitations to one user (rules I2). */
const receivedInvitationsQuery = (uid: string) => query(refs.invitations(), where("inviteeId", "==", uid));

const toPendingInvitations = ({ docs }: QuerySnapshot<BudgetInvitationDoc>): BudgetPendingInvitation[] =>
  docs.map((invitation) => {
    const { accountId, inviterId, createdAt } = invitation.data();
    return { accountId, inviterId, createdAt };
  });

/** The user's pending invitations without what is encrypted, so the Budget may be locked ("Waiting for you" on Start). */
export const getReceivedBudgetInvitations = async (uid: string): Promise<BudgetPendingInvitation[]> =>
  toPendingInvitations(await getDocs(receivedInvitationsQuery(uid)));

export const subscribeToReceivedBudgetInvitations = (
  uid: string,
  callback: (invitations: BudgetPendingInvitation[]) => void,
  onError: (error: FirestoreError) => void,
) => onSnapshot(receivedInvitationsQuery(uid), (snapshot) => callback(toPendingInvitations(snapshot)), onError);

/** The account key (unwrapped with the invitee's private key) and the payload of an invitation to the user. */
const openInvitation = async ({ uid, privateKey }: UnlockedBudget, invitation: BudgetInvitationDoc) => {
  if (!privateKey) throw new Error("planning:errors.budget.privateKeyMissing");
  const { accountId } = invitation;
  const accountKey = await unwrapFromSender(
    {
      wrappedKey: invitation.wrappedAccountKey.toUint8Array(),
      ephemeralPublicKey: invitation.ephemeralPublicKey.toUint8Array(),
    },
    privateKey,
    invitationKeyAad(accountId, uid),
  );
  const payload = await decryptJson<BudgetInvitationPayload>(
    invitation.payload.toUint8Array(),
    accountKey,
    paths.invitation(accountId, uid),
  );
  return { accountKey, payload };
};

/**
 * The user's pending invitations (Budget banner), oldest first. An invitation that cannot be opened (a malformed one,
 * accepted risk R2 in `budget_invitations.md`) is left out; without a private key (its creation failed, retried at the next unlock) there are none.
 */
export const getBudgetInvitations = async (budget: UnlockedBudget): Promise<BudgetReceivedInvitation[]> => {
  if (!budget.privateKey) return [];
  const snapshot = await getDocs(receivedInvitationsQuery(budget.uid));
  const opened = (
    await Promise.all(
      snapshot.docs.map(async (invitationDoc) => {
        const invitation = invitationDoc.data();
        try {
          return [{ invitation, payload: (await openInvitation(budget, invitation)).payload }];
        } catch (error) {
          reportError(error);
          return [];
        }
      }),
    )
  ).flat();
  const profiles = await profilesOf([
    ...new Set(opened.flatMap(({ invitation, payload }) => [invitation.inviterId, ...payload.memberIds])),
  ]);

  return opened
    .map(({ invitation, payload: { memberIds, ...account } }) => ({
      ...account,
      accountId: invitation.accountId,
      inviter: personOf(profiles, invitation.inviterId),
      members: memberIds.map((uid) => personOf(profiles, uid)),
      createdAt: invitation.createdAt,
    }))
    .sort((a, b) => a.createdAt - b.createdAt);
};

const readInvitation = async (uid: string, accountId: string) => {
  const invitation = (await getDoc(refs.invitation(accountId, uid))).data();
  if (!invitation) throw new Error("planning:errors.budget.invitationNotFound");
  return invitation;
};

/**
 * Commits the invitee's answer with `batch`: the invitation and the invitee's unread notification of it go, and the
 * inviter is notified (the invitee cannot read the account, so not its current owner; never with the account name).
 */
const answerInvitation = async (
  uid: string,
  { accountId, inviterId }: BudgetInvitationDoc,
  type: Extract<NotificationType, "budget_invitation_accepted" | "budget_invitation_rejected">,
  batch: WriteBatch,
) => {
  const [sender, unread] = await Promise.all([
    getNotificationSender(uid),
    getUnreadNotificationRefs([sourceNotificationRef(uid, "budget_invitation", accountId)]),
  ]);
  const notification = createNotification(inviterId, sender, { type, budgetAccountId: accountId });
  batch.delete(refs.invitation(accountId, uid)).set(notification.ref, notification.data);
  unread.forEach((ref) => batch.delete(ref));
  await batch.commit();
};

/**
 * Accepts an invitation in one batch (ADR 0003 §4): the account key, unwrapped with the private key, is re-wrapped with
 * the user key into the account's `wrappedKeys`, and the user is appended to `memberIds` of the account and of every
 * month and recurring document of it. The payloads stay as they are: the user's own entries are filled in by their
 * rules on read (`memberEntries`). Fails with
 * `errors.budget.invitationNotFound`, `errors.budget.privateKeyMissing` or `errors.budget.invitationCurrencyMismatch`
 * (the user's main currency differs from the members').
 */
export const acceptBudgetInvitation = async (budget: UnlockedBudget, accountId: string): Promise<void> => {
  const { uid, userKey } = budget;
  const [invitation, profile] = await Promise.all([readInvitation(uid, accountId), getBudgetProfile(budget)]);
  const { accountKey, payload } = await openInvitation(budget, invitation);
  if (payload.mainCurrency !== profile?.mainCurrency) {
    throw new Error("planning:errors.budget.invitationCurrencyMismatch");
  }

  // A pending invitee may list the account's documents (rules M1 / R1); each mirrors the account's members (M2 / R2)
  const [months, recurring] = await Promise.all([
    getDocs(query(refs.months(), where("accountId", "==", accountId))),
    getDocs(query(refs.allRecurring(), where("accountId", "==", accountId))),
  ]);
  const batch = writeBatch(fb.firestore).update(refs.account(accountId), {
    memberIds: arrayUnion(uid),
    [`wrappedKeys.${uid}`]: toBytes(await wrapDataKey(accountKey, userKey, paths.account(accountId))),
  });
  [...months.docs, ...recurring.docs].forEach(({ ref }) => batch.update(ref, { memberIds: arrayUnion(uid) }));
  await answerInvitation(uid, invitation, "budget_invitation_accepted", batch);
  cachedAccountKeys(budget).set(accountId, Promise.resolve(accountKey));
};

/** Rejects an invitation: it goes and the inviter is notified. */
export const rejectBudgetInvitation = async ({ uid }: UnlockedBudget, accountId: string): Promise<void> =>
  answerInvitation(uid, await readInvitation(uid, accountId), "budget_invitation_rejected", writeBatch(fb.firestore));

// ---------------------------------------------------------------------------
// Leaving and removal (ADR 0003 §7): no key rotation, the departing member's entries are stripped
// ---------------------------------------------------------------------------

/**
 * Adds to `batch` every month and the recurring document of the account, re-encrypted with the same account key without
 * the per-member entries of `uids` (and with `memberIds`, when given).
 */
const stripMemberEntries = async (
  batch: WriteBatch,
  budget: UnlockedBudget,
  accountId: string,
  account: Pick<StoredBudgetAccountDoc, "memberIds" | "wrappedKeys">,
  uids: string[],
  memberIds?: string[],
) => {
  const accountKey = await getAccountKey(budget, accountId, account);
  const [months, recurring] = await Promise.all([
    getDocs(accountMonthsQuery(budget.uid, accountId)),
    getDoc(refs.recurring(accountId)),
  ]);
  await Promise.all(
    months.docs.map(async (monthDoc) => {
      const { month, payload } = monthDoc.data();
      const path = paths.month(accountId, month);
      const stored = await decryptJson<BudgetMonthPayload>(payload.toUint8Array(), accountKey, path);
      const stripped = uids.reduce(withoutMemberMonth, stored);
      batch.update(monthDoc.ref, { ...(memberIds && { memberIds }), payload: toBytes(await encryptJson(stripped, accountKey, path)) });
    }),
  );
  const recurringData = recurring.data();
  if (recurringData) {
    const path = paths.recurring(accountId);
    const stored = await decryptJson<BudgetRecurringPayload>(recurringData.payload.toUint8Array(), accountKey, path);
    const stripped = uids.reduce(withoutMemberRecurring, stored);
    batch.update(refs.recurring(accountId), { ...(memberIds && { memberIds }), payload: toBytes(await encryptJson(stripped, accountKey, path)) });
  }
};

/**
 * Takes `memberId` off a shared account in one batch: out of `memberIds` (the account, every month and the recurring
 * document) and `wrappedKeys`, and every remaining member but the caller (`uid`) notified. Unlocked (`budget` given),
 * their per-member entries are stripped from every payload; locked (Reset budget without the keys) the payloads stay
 * as they are and `memberId` is added to `departedMemberIds` for the next member to unlock (`clearDepartedMembers`).
 * The account key is not rotated (accepted risk). An owner taking themselves off (Reset budget only) hands the account
 * to the earliest-joined Co-owner in the same write, who is told so.
 */
const dropMember = async (
  uid: string,
  budget: UnlockedBudget | null,
  accountId: string,
  account: Pick<StoredBudgetAccountDoc, "memberIds" | "ownerId" | "wrappedKeys">,
  memberId: string,
  type: Extract<NotificationType, "budget_member_left" | "budget_member_removed">,
) => {
  const memberIds = account.memberIds.filter((id) => id !== memberId);
  const handover = account.ownerId === memberId;
  const batch = writeBatch(fb.firestore).update(refs.account(accountId), {
    memberIds,
    [`wrappedKeys.${memberId}`]: deleteField(),
    ...(handover && { ownerId: memberIds[0] }),
    ...(!budget && { departedMemberIds: arrayUnion(memberId) }),
  });
  if (budget) {
    await stripMemberEntries(batch, budget, accountId, account, [memberId], memberIds);
  } else {
    const [months, recurring] = await Promise.all([
      getDocs(accountMonthsQuery(uid, accountId)),
      getDoc(refs.recurring(accountId)),
    ]);
    [...months.docs, ...(recurring.exists() ? [recurring] : [])].forEach(({ ref }) => batch.update(ref, { memberIds }));
  }

  const sender = await getNotificationSender(uid);
  memberIds
    .filter((id) => id !== uid)
    .forEach((recipient) => {
      const notification = createNotification(recipient, sender, { type, budgetAccountId: accountId });
      batch.set(notification.ref, notification.data);
    });
  if (handover) {
    const notification = createNotification(memberIds[0], sender, {
      type: "budget_ownership_transferred",
      budgetAccountId: accountId,
    });
    batch.set(notification.ref, notification.data);
  }
  await batch.commit();
};

/**
 * Strips the entries of the members gone in a locked reset (`departedMemberIds`) from every month and the recurring
 * document of the account and clears the marker, in one batch (A8). Run by the next member to read their accounts.
 */
const clearDepartedMembers = async (budget: UnlockedBudget, accountId: string, account: StoredBudgetAccountDoc) => {
  const departed = account.departedMemberIds ?? [];
  // Only the uids stripped here: one marked by a reset meanwhile stays for the next read
  const batch = writeBatch(fb.firestore).update(refs.account(accountId), { departedMemberIds: arrayRemove(...departed) });
  await stripMemberEntries(batch, budget, accountId, account, departed);
  await batch.commit();
};

/**
 * A Co-owner leaves a shared account (ADR 0003 §7): the account and its transactions disappear from their Budget and
 * their own categorizations of it are erased. Fails with `errors.budget.ownerCannotLeave` for the Account owner.
 */
export const leaveBudgetAccount = async (budget: UnlockedBudget, accountId: string): Promise<void> => {
  const account = await readAccount(accountId);
  if (account.ownerId === budget.uid) throw new Error("planning:errors.budget.ownerCannotLeave");
  await dropMember(budget.uid, budget, accountId, account, budget.uid, "budget_member_left");
  cachedAccountKeys(budget).delete(accountId);
};

/**
 * The Account owner removes a Co-owner, with the same effect as their leaving. Fails with
 * `errors.budget.notAccountOwner` or `errors.budget.memberNotFound` (not a Co-owner of the account).
 */
export const removeBudgetAccountMember = async (
  budget: UnlockedBudget,
  accountId: string,
  memberId: string,
): Promise<void> => {
  const account = await readAccount(accountId);
  if (account.ownerId !== budget.uid) throw new Error("planning:errors.budget.notAccountOwner");
  if (memberId === budget.uid || !account.memberIds.includes(memberId)) {
    throw new Error("planning:errors.budget.memberNotFound");
  }
  await dropMember(budget.uid, budget, accountId, account, memberId, "budget_member_removed");
};

/**
 * The Account owner hands ownership to a Co-owner at once (no acceptance) and becomes a Co-owner; the new owner is
 * notified in the same batch. Pending invitations stay valid and pass to the new owner. Fails with
 * `errors.budget.notAccountOwner` or `errors.budget.memberNotFound` (not a Co-owner of the account).
 */
export const transferBudgetAccountOwnership = async (
  { uid }: UnlockedBudget,
  accountId: string,
  memberId: string,
): Promise<void> => {
  const [account, sender] = await Promise.all([readAccount(accountId), getNotificationSender(uid)]);
  if (account.ownerId !== uid) throw new Error("planning:errors.budget.notAccountOwner");
  if (memberId === uid || !account.memberIds.includes(memberId)) throw new Error("planning:errors.budget.memberNotFound");

  const notification = createNotification(memberId, sender, {
    type: "budget_ownership_transferred",
    budgetAccountId: accountId,
  });
  await writeBatch(fb.firestore)
    .update(refs.account(accountId), { ownerId: memberId })
    .set(notification.ref, notification.data)
    .commit();
};

/**
 * Remembers which Flaner account (or `null`: skip) each bank account of an imported file goes to, merged into the
 * mappings already stored in the encrypted profile. Writes nothing when nothing changes.
 */
export const rememberFileAccountMappings = async (
  budget: UnlockedBudget,
  mappings: BudgetProfile["fileAccountMappings"],
): Promise<void> => {
  const profile = await getBudgetProfile(budget);
  if (!profile) return;

  const fileAccountMappings = { ...profile.fileAccountMappings, ...mappings };
  if (Object.entries(mappings).every(([fileAccount, target]) => profile.fileAccountMappings[fileAccount] === target)) {
    return;
  }

  await updateDoc(refs.profile(budget.uid), {
    payload: await profilePayloadBytes(budget, profile, { fileAccountMappings }),
    updatedAt: Date.now(),
  });
};

/**
 * Saves an import template in the encrypted profile: a template of the same name (case-insensitively) is replaced,
 * else it is added. A file with the template's header is then recognized by it.
 */
export const saveImportTemplate = async (budget: UnlockedBudget, template: ImportTemplate): Promise<void> => {
  const profile = await getBudgetProfile(budget);
  if (!profile) return;

  await updateDoc(refs.profile(budget.uid), {
    payload: await profilePayloadBytes(budget, profile, {
      importTemplates: withImportTemplate(profile.importTemplates ?? [], template),
    }),
    updatedAt: Date.now(),
  });
};

// ---------------------------------------------------------------------------
// Categorization rules: one encrypted document per user (`budget_rules/{uid}`)
// ---------------------------------------------------------------------------

const decryptRules = async ({ uid, userKey }: UnlockedBudget, data: BudgetRulesDoc | undefined): Promise<BudgetRule[]> => {
  if (!data) return [];
  const { rules } = await decryptJson<BudgetRulesPayload>(data.payload.toUint8Array(), userKey, paths.rules(uid));
  return rules;
};

/** The user's categorization rules (none before the first category is set). */
export const getBudgetRules = async (budget: UnlockedBudget): Promise<BudgetRule[]> =>
  decryptRules(budget, (await getDoc(refs.rules(budget.uid))).data());

const readRules = async (transaction: Transaction, budget: UnlockedBudget) =>
  decryptRules(budget, (await transaction.get(refs.rules(budget.uid))).data());

const writeRules = async (transaction: Transaction, { uid, userKey }: UnlockedBudget, rules: BudgetRule[]) => {
  const payload: BudgetRulesPayload = { rules };
  const rulesDoc: BudgetRulesDoc = {
    payload: toBytes(await encryptJson(payload, userKey, paths.rules(uid))),
    updatedAt: Date.now(),
  };
  transaction.set(refs.rules(uid), rulesDoc);
};

/** A category the user set or changed on a transaction: it teaches the transaction's counterparty a rule. */
type RuleLesson = { subject: RuleSubject; categoryId: string };

/**
 * Teaches the lessons in order (the latest wins) inside the caller's transaction; the rules were read with its other
 * reads (`rules`). Writes only when a rule changed.
 */
const teachRules = async (transaction: Transaction, budget: UnlockedBudget, rules: BudgetRule[], lessons: RuleLesson[]) => {
  const learned = lessons.reduce((current, { subject, categoryId }) => learnRule(current, subject, categoryId), rules);
  if (learned !== rules) await writeRules(transaction, budget, learned);
};

/** Settings → Rules: applies one change to the stored rules in a transaction. */
const changeRules = (budget: UnlockedBudget, change: (rules: BudgetRule[]) => BudgetRule[]): Promise<BudgetRule[]> =>
  runTransaction(fb.firestore, async (transaction) => {
    const rules = await readRules(transaction, budget);
    const next = change(rules);
    if (next !== rules) await writeRules(transaction, budget, next);
    return next;
  });

/** Settings → Rules: changes a rule's category, keywords and / or turns its account off (`editRule`). */
export const editBudgetRule = (
  budget: UnlockedBudget,
  ruleId: string,
  changes: BudgetRuleChanges,
): Promise<BudgetRule[]> => changeRules(budget, (rules) => editRule(rules, ruleId, changes));

export const deleteBudgetRule = (budget: UnlockedBudget, ruleId: string): Promise<BudgetRule[]> =>
  changeRules(budget, (rules) => deleteRule(rules, ruleId));

/** A confirmed new transaction with a category teaches a rule (a manual entry; an import row changed in the preview). */
const lessonsFromNew = (inputs: BudgetTransactionInput[]): RuleLesson[] =>
  inputs.flatMap((input) =>
    input.confirmed && input.categoryId ? [{ subject: input, categoryId: input.categoryId }] : [],
  );

// ---------------------------------------------------------------------------
// Transactions: one encrypted month document per account and month
// ---------------------------------------------------------------------------

/** A transaction as the viewer sees it (`resolveTransaction`), without its account (the month document's). */
type ResolvedTransaction = Omit<BudgetTransaction, "accountId">;

type TransactionRead = ReadItem<StoredBudgetTransaction, ResolvedTransaction>;

/**
 * A decrypted month for the viewer: their transactions, what was read (so a write keeps the other members' entries)
 * and the members it is stored for (its own copy, or the account's for a month that does not exist yet).
 */
type OpenedMonth = { transactions: ResolvedTransaction[]; read: TransactionRead[]; memberIds: string[] };

/** Reads one document: with `getDoc`, or inside a transaction (`readerIn`). */
type DocReader = <T>(ref: DocumentReference<T>) => Promise<T | undefined>;

const readDoc: DocReader = async (ref) => (await getDoc(ref)).data();

/** The viewer's rules and tree, read once on first use (only when an item on a shared account lacks their entry). */
const viewerSource = (budget: UnlockedBudget, read: DocReader) => {
  let viewer: Promise<BudgetViewer> | undefined;
  return () => {
    viewer ??= (async () => {
      const [rulesData, treeData] = await Promise.all([read(refs.rules(budget.uid)), read(refs.categories(budget.uid))]);
      const rules = await decryptRules(budget, rulesData);
      const tree = treeData ? await decryptCategories(budget, treeData) : { expense: [], income: [] };
      return { uid: budget.uid, guess: (subject) => guessCategory(rules, tree, subject) };
    })();
    return viewer;
  };
};

type ViewerSource = ReturnType<typeof viewerSource>;

// One viewer per Firestore transaction (its reads stay inside the transaction)
const transactionViewers = new WeakMap<Transaction, ViewerSource>();

const viewerIn = (transaction: Transaction, budget: UnlockedBudget): ViewerSource => {
  const source =
    transactionViewers.get(transaction) ?? viewerSource(budget, async (ref) => (await transaction.get(ref)).data());
  transactionViewers.set(transaction, source);
  return source;
};

/** A viewer that never guesses: for items that all carry the viewer's own entry. */
const ownEntriesOnly = (uid: string): BudgetViewer => ({ uid, guess: () => null });

/** Decrypts a month and resolves every transaction for the viewer (ADR 0003 §6). */
const openMonth = async (budget: UnlockedBudget, data: BudgetMonthDoc, viewer: ViewerSource): Promise<OpenedMonth> => {
  const { accountId, month, memberIds } = data;
  const { transactions } = await decryptJson<BudgetMonthPayload>(
    data.payload.toUint8Array(),
    await getAccountKey(budget, accountId),
    paths.month(accountId, month),
  );
  const who = needsGuess(transactions, budget.uid) ? await viewer() : ownEntriesOnly(budget.uid);
  const read = transactions.map((stored) => ({ stored, resolved: resolveTransaction(stored, who) }));
  return { transactions: read.map(({ resolved }) => resolved), read, memberIds };
};

/** The account's members, read inside the transaction: a new month or recurring document mirrors them. */
const accountMemberIds = async (transaction: Transaction, accountId: string) => {
  const account = (await transaction.get(refs.account(accountId))).data();
  if (!account) throw new Error("planning:errors.budget.accountNotFound");
  return account.memberIds;
};

const readMonth = async (
  transaction: Transaction,
  budget: UnlockedBudget,
  accountId: string,
  month: BudgetMonth,
): Promise<OpenedMonth> => {
  const data = (await transaction.get(refs.month(accountId, month))).data();
  if (data) return openMonth(budget, data, viewerIn(transaction, budget));
  return { transactions: [], read: [], memberIds: await accountMemberIds(transaction, accountId) };
};

/**
 * Encrypts and writes the month (deletes it once empty); fails with `errors.budget.monthTooLarge` above the size guard.
 * Only the viewer's own entries change (`storeTransaction`; `read`: every transaction this write
 * read, by `accountId/id`, so one moved in from another month of the account keeps its entries too).
 */
const writeMonth = async (
  transaction: Transaction,
  budget: UnlockedBudget,
  { accountId, month }: MonthSlot,
  { transactions, memberIds }: Pick<OpenedMonth, "transactions" | "memberIds">,
  read: Map<string, TransactionRead>,
) => {
  const ref = refs.month(accountId, month);
  if (transactions.length === 0) {
    transaction.delete(ref);
    return;
  }

  const payload: BudgetMonthPayload = {
    transactions: transactions.map((next) => storeTransaction(next, read.get(`${accountId}/${next.id}`), budget.uid)),
  };
  const accountKey = await getAccountKey(budget, accountId);
  const sealed = await encryptJson(payload, accountKey, paths.month(accountId, month));
  if (sealed.byteLength > MAX_MONTH_PAYLOAD_BYTES) throw new Error("planning:errors.budget.monthTooLarge");

  const monthDoc: BudgetMonthDoc = { accountId, memberIds, month, payload: toBytes(sealed) };
  transaction.set(ref, monthDoc);
};

/** Every transaction of the user's accounts dated in the months `from`..`to` (inclusive, `YYYY-MM`). */
export const getBudgetTransactions = async (
  budget: UnlockedBudget,
  { from, to }: { from: BudgetMonth; to: BudgetMonth },
): Promise<BudgetTransaction[]> => {
  const snapshot = await getDocs(
    query(
      refs.months(),
      where("memberIds", "array-contains", budget.uid),
      where("month", ">=", from),
      where("month", "<=", to),
    ),
  );

  const viewer = viewerSource(budget, readDoc);
  const months = await Promise.all(
    snapshot.docs.map(async (monthDoc) => {
      const data = monthDoc.data();
      const { transactions } = await openMonth(budget, data, viewer);
      return transactions.map((transaction): BudgetTransaction => ({ ...transaction, accountId: data.accountId }));
    }),
  );
  return months.flat();
};

/** Every month `from`..`to` (inclusive, `YYYY-MM`). */
const monthsBetween = (from: BudgetMonth, to: BudgetMonth): BudgetMonth[] => {
  const months: BudgetMonth[] = [];
  for (let [year, month] = from.split("-").map(Number); `${year}-${String(month).padStart(2, "0")}` <= to; ) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
    [year, month] = month === 12 ? [year + 1, 1] : [year, month + 1];
  }
  return months;
};

/** The transactions of one account dated in the months `from`..`to`: only that account's month documents are read. */
export const getAccountTransactions = async (
  budget: UnlockedBudget,
  accountId: string,
  { from, to }: { from: BudgetMonth; to: BudgetMonth },
): Promise<BudgetTransaction[]> => {
  const viewer = viewerSource(budget, readDoc);
  const months = await Promise.all(
    monthsBetween(from, to).map(async (month) => {
      const data = (await getDoc(refs.month(accountId, month))).data();
      if (!data) return [];
      const { transactions } = await openMonth(budget, data, viewer);
      return transactions.map((transaction): BudgetTransaction => ({ ...transaction, accountId }));
    }),
  );
  return months.flat();
};

/** Adds a transaction; a confirmed one with a category (manual entry) teaches its counterparty's rule. */
export const addBudgetTransaction = async (
  budget: UnlockedBudget,
  input: BudgetTransactionInput,
): Promise<BudgetTransaction> => {
  const { accountId, ...stored } = input;
  const month = monthOfDate(input.date);
  const id = crypto.randomUUID();

  const lessons = lessonsFromNew([input]);

  await runTransaction(fb.firestore, async (transaction) => {
    const months = await readMonths(transaction, budget, [{ accountId, month }]);
    months.get(slotId({ accountId, month }))?.transactions.push({ id, ...stored });
    const recurring = await syncRecurring(transaction, budget, months, [input]);
    // A Firestore transaction reads everything before its first write
    const rules = lessons.length > 0 ? await readRules(transaction, budget) : [];
    await writeMonths(transaction, budget, months);
    await writeRecurringLists(transaction, budget, recurring);
    await teachRules(transaction, budget, rules, lessons);
  });

  return { id, ...input };
};

/**
 * Adds an import's transactions in one transaction: every affected month is read, then written. An import that
 * would push any month over the size guard fails as a whole with `errors.budget.importTooLarge`. Rows whose category
 * was set or changed in the preview (confirmed) teach rules; guesses left untouched (unconfirmed) do not.
 * A transaction split off in the preview keeps its split-offs, checked as Split off checks them
 * (`errors.budget.splitOffsTooLarge`); their categories teach no rule. An imported refund link fails it
 * (`errors.budget.linkedLocked`). `recurring` (Recurring? toggles): each becomes a recurring transaction in the
 * same write, as in Add as recurring (`recurringFromGroup` over its history plus its imported rows).
 */
export const importBudgetTransactions = async (
  budget: UnlockedBudget,
  inputs: BudgetTransactionInput[],
  recurring: BudgetImportRecurringInput[] = [],
): Promise<BudgetTransaction[]> => {
  // Split off in the preview: the same rules as Split off; a refund is linked only once both sides are stored
  for (const input of inputs) {
    if (input.refundOf || input.splitOffs?.some((splitOff) => splitOff.refund)) throw linkedLocked();
    checkSplitOffs(input);
  }
  const added = inputs.map((input): BudgetTransaction => ({ id: crypto.randomUUID(), ...input }));
  const createdAt = Date.now();
  const toCreate = recurring.map(({ rule, history, inputIndexes }) => {
    const group = [...history, ...inputIndexes.flatMap((index) => added[index] ?? [])];
    return { created: recurringFromGroup(group, rule, { id: crypto.randomUUID(), createdAt }), group };
  });

  const lessons = lessonsFromNew(inputs);

  await runTransaction(fb.firestore, async (transaction) => {
    // A Firestore transaction reads everything before its first write
    const months = await readMonths(transaction, budget, added.map(slotOf));
    for (const { accountId, ...stored } of added) {
      months.get(slotId(slotOf({ accountId, date: stored.date })))?.transactions.push(stored);
    }
    const synced = await syncRecurring(transaction, budget, months, added);
    const lists = await withCreatedRecurring(transaction, budget, months, synced, toCreate);
    const rules = lessons.length > 0 ? await readRules(transaction, budget) : [];
    try {
      await writeMonths(transaction, budget, months);
    } catch (error) {
      if (error instanceof Error && error.message === "planning:errors.budget.monthTooLarge") {
        throw new Error("planning:errors.budget.importTooLarge");
      }
      throw error;
    }
    await writeRecurringLists(transaction, budget, lists);
    await teachRules(transaction, budget, rules, lessons);
  });

  return added;
};

export const deleteBudgetTransaction = (budget: UnlockedBudget, ref: BudgetTransactionRef): Promise<void> =>
  deleteBudgetTransactions(budget, [ref]);

type MonthSlot = { accountId: string; month: BudgetMonth };

const slotId = ({ accountId, month }: MonthSlot) => `${accountId}_${month}`;

const slotOf = ({ accountId, date }: Pick<BudgetTransaction, "accountId" | "date">): MonthSlot => ({
  accountId,
  month: monthOfDate(date),
});

type LoadedMonth = OpenedMonth & { slot: MonthSlot };
type LoadedMonths = Map<string, LoadedMonth>;

/** Reads every slot once (a Firestore transaction needs all reads before its first write). */
const readMonths = async (transaction: Transaction, budget: UnlockedBudget, slots: MonthSlot[]): Promise<LoadedMonths> => {
  const unique = new Map(slots.map((slot) => [slotId(slot), slot]));
  const loaded = await Promise.all(
    [...unique.values()].map(
      async (slot): Promise<LoadedMonth> => ({ slot, ...(await readMonth(transaction, budget, slot.accountId, slot.month)) }),
    ),
  );
  return new Map(loaded.map((month) => [slotId(month.slot), month]));
};

const writeMonths = (transaction: Transaction, budget: UnlockedBudget, months: LoadedMonths) => {
  // Keyed by account and id: a transaction moved to another account takes none of the old account's member entries
  const read = new Map(
    [...months.values()].flatMap((month) =>
      month.read.map((item): [string, TransactionRead] => [`${month.slot.accountId}/${item.stored.id}`, item]),
    ),
  );
  return Promise.all([...months.values()].map((month) => writeMonth(transaction, budget, month.slot, month, read)));
};

const missingTransaction = () => new Error("planning:errors.budget.transactionMissing");
const linkedLocked = () => new Error("planning:errors.budget.linkedLocked");
const splitOffsTooLarge = () => new Error("planning:errors.budget.splitOffsTooLarge");

const linkSlot = ({ accountId, month }: BudgetLinkRef): MonthSlot => ({ accountId, month });

/** The stored transaction and its position in an already read month. */
const locate = (months: LoadedMonths, slot: MonthSlot, id: string) => {
  const month = months.get(slotId(slot));
  const index = month ? month.transactions.findIndex((stored) => stored.id === id) : -1;
  if (!month || index === -1) return null;
  return { month, index, stored: month.transactions[index] };
};

const locateOrThrow = (months: LoadedMonths, slot: MonthSlot, id: string) => {
  const found = locate(months, slot, id);
  if (!found) throw missingTransaction();
  return found;
};

/** Removes a refund split-off; its amount returns to the split-off it was carved out of, or to the rest. */
const dropRefundSplitOff = (purchase: ResolvedTransaction, splitOffId: string): ResolvedTransaction => {
  const splitOffs = purchase.splitOffs ?? [];
  const removed = splitOffs.find((splitOff) => splitOff.id === splitOffId);
  if (!removed) return purchase;
  return {
    ...purchase,
    splitOffs: splitOffs
      .filter((splitOff) => splitOff.id !== splitOffId)
      .map((splitOff) =>
        splitOff.id === removed.parentSplitOffId ? { ...splitOff, amount: splitOff.amount + removed.amount } : splitOff,
      ),
  };
};

/** A refund that counts again: no link, not excluded. */
const releaseRefund = ({ refundOf: _link, ...refund }: ResolvedTransaction): ResolvedTransaction => ({
  ...refund,
  excluded: false,
});

/**
 * The other side of each link a transaction (`sourceId`) holds, and what cleaning it up means there: drop the refund
 * split-off from the purchase, or release the refund.
 */
type LinkEnd = { target: BudgetLinkRef; sourceId: string } & (
  | { side: "purchase"; splitOffId: string }
  | { side: "refund" }
);

const linksOf = (stored: Pick<BudgetTransaction, "id" | "refundOf"> & { splitOffs?: Pick<BudgetSplitOff, "refund">[] }): LinkEnd[] => {
  const ends: LinkEnd[] = [];
  if (stored.refundOf) {
    ends.push({ target: stored.refundOf, sourceId: stored.id, side: "purchase", splitOffId: stored.refundOf.splitOffId });
  }
  for (const splitOff of stored.splitOffs ?? []) {
    if (splitOff.refund) ends.push({ target: splitOff.refund, sourceId: stored.id, side: "refund" });
  }
  return ends;
};

/**
 * Cleans up the far side of a link whose near side goes away. A far side that is missing, or no longer points back
 * at the near side (relinked meanwhile), is left as it is.
 */
const detach = (months: LoadedMonths, link: LinkEnd) => {
  const found = locate(months, linkSlot(link.target), link.target.transactionId);
  if (!found) return;
  if (link.side === "purchase") {
    const pointsBack = found.stored.splitOffs?.some(
      (splitOff) => splitOff.id === link.splitOffId && splitOff.refund?.transactionId === link.sourceId,
    );
    if (pointsBack) found.month.transactions[found.index] = dropRefundSplitOff(found.stored, link.splitOffId);
  } else if (found.stored.refundOf?.transactionId === link.sourceId) {
    found.month.transactions[found.index] = releaseRefund(found.stored);
  }
};

/** Where a linked far side sits, for re-matching recurring occurrences around it (none when it is missing). */
const linkedDays = (months: LoadedMonths, targets: BudgetLinkRef[]) =>
  targets.flatMap((target) => {
    const found = locate(months, linkSlot(target), target.transactionId);
    return found ? [{ accountId: target.accountId, date: found.stored.date }] : [];
  });

/** Reads the slots not read yet into `months` (still before the transaction's first write). */
const readMoreMonths = async (
  transaction: Transaction,
  budget: UnlockedBudget,
  months: LoadedMonths,
  slots: MonthSlot[],
) => {
  const more = await readMonths(
    transaction,
    budget,
    slots.filter((slot) => !months.has(slotId(slot))),
  );
  more.forEach((month, id) => months.set(id, month));
};

/**
 * Deletes the transactions, each from its month, with their split-offs. A linked refund on the other side is cleaned
 * up: a deleted refund removes its refund split-off from the purchase; a deleted purchase makes its refunds count
 * again. Every affected month (other months and accounts included) is written in one transaction.
 */
export const deleteBudgetTransactions = async (budget: UnlockedBudget, refs: BudgetTransactionRef[]): Promise<void> => {
  const ids = new Set(refs.map((ref) => ref.id));

  await runTransaction(fb.firestore, async (transaction) => {
    const months = await readMonths(transaction, budget, refs.map(slotOf));
    const links = refs
      .flatMap((ref) => {
        const found = locate(months, slotOf(ref), ref.id);
        return found ? linksOf(found.stored) : [];
      })
      .filter(({ target }) => !ids.has(target.transactionId));
    await readMoreMonths(transaction, budget, months, links.map(({ target }) => linkSlot(target)));

    for (const month of months.values()) {
      month.transactions = month.transactions.filter((stored) => !ids.has(stored.id));
    }
    // Before re-matching: a released refund counts (and can match) again
    links.forEach((link) => detach(months, link));
    const recurring = await syncRecurring(transaction, budget, months, [
      ...refs,
      ...linkedDays(
        months,
        links.map(({ target }) => target),
      ),
    ]);
    await writeMonths(transaction, budget, months);
    await writeRecurringLists(transaction, budget, recurring);
  });
};

/**
 * Applies the edits; a new `date` or `accountId` moves the transaction to that month / account document. Every
 * affected month document is read and written in one transaction, so a move never leaves a copy or loses the row.
 * The frozen import fields (`importHash`, `sourceFile`, `counterpartyAccount`) always keep their stored values:
 * the stored transaction is spread and only the patch's fields override it. A category set or changed (not cleared,
 * not merely confirmed) teaches the counterparty's rule, in the same transaction. Both sides of a refund link keep
 * their date, account, type and currency, a linked refund keeps its amount and stays excluded
 * (`errors.budget.linkedLocked`), a split transaction keeps its type (`errors.budget.splitTypeLocked`) and an amount
 * above its split-offs (`errors.budget.splitOffsTooLarge`).
 */
export const updateBudgetTransactions = async (
  budget: UnlockedBudget,
  updates: BudgetTransactionUpdate[],
): Promise<BudgetTransaction[]> =>
  runTransaction(fb.firestore, async (transaction) => {
    const targetOf = ({ ref, patch }: BudgetTransactionUpdate) =>
      slotOf({ accountId: patch.accountId ?? ref.accountId, date: patch.date ?? ref.date });
    const months = await readMonths(transaction, budget, [
      ...updates.map(({ ref }) => slotOf(ref)),
      ...updates.map(targetOf),
    ]);
    const teaches = updates.some(({ patch }) => !!patch.categoryId);
    const rules = teaches ? await readRules(transaction, budget) : [];
    const lessons: RuleLesson[] = [];
    const monthAt = (slot: MonthSlot) => {
      const month = months.get(slotId(slot));
      if (!month) throw missingTransaction();
      return month;
    };

    const updated = updates.map((update) => {
      const { ref, patch } = update;
      const source = monthAt(slotOf(ref));
      const index = source.transactions.findIndex((stored) => stored.id === ref.id);
      if (index === -1) throw missingTransaction();

      const stored = source.transactions[index];
      const changes = (key: "amount" | "amountMain" | "currency" | "excluded" | "date" | "type") =>
        patch[key] !== undefined && patch[key] !== stored[key];
      if (stored.refundOf || stored.splitOffs?.some((splitOff) => splitOff.refund)) {
        // Both sides of a link keep their place (the link points at their month), date, type
        // and currency (the refund split-off is in the purchase's currency)
        const moved = slotId(targetOf(update)) !== slotId(slotOf(ref));
        if (moved || changes("date") || changes("type") || changes("currency")) throw linkedLocked();
      }
      // Split-off categories belong to the transaction's type's tree
      if (stored.splitOffs?.length && changes("type")) throw new Error("planning:errors.budget.splitTypeLocked");
      if (stored.refundOf) {
        // A linked refund's amount is locked (its split-off on the purchase mirrors it), and it stays excluded
        if (changes("amount") || changes("amountMain") || changes("excluded")) {
          throw linkedLocked();
        }
      }
      if (patch.amount !== undefined && splitRest({ amount: patch.amount, splitOffs: stored.splitOffs }) <= 0) {
        throw splitOffsTooLarge();
      }
      const next: BudgetTransaction = {
        ...stored,
        accountId: ref.accountId,
        ...patch,
        id: stored.id,
        importHash: stored.importHash,
        sourceFile: stored.sourceFile,
        counterpartyAccount: stored.counterpartyAccount,
      };
      const { accountId, ...nextStored } = next;
      if (next.categoryId && next.categoryId !== stored.categoryId) {
        lessons.push({ subject: next, categoryId: next.categoryId });
      }

      const target = monthAt(targetOf(update));
      if (target === source) {
        source.transactions[index] = nextStored;
      } else {
        source.transactions.splice(index, 1);
        target.transactions.push(nextStored);
      }
      return { ...nextStored, accountId };
    });

    // Matches follow a re-dated, moved or re-categorized transaction: its old and new days are re-matched
    const recurring = await syncRecurring(transaction, budget, months, [...updates.map(({ ref }) => ref), ...updated]);
    await writeMonths(transaction, budget, months);
    await writeRecurringLists(transaction, budget, recurring);
    await teachRules(transaction, budget, rules, lessons);
    return updated;
  });

// ---------------------------------------------------------------------------
// Split-offs and refunds (GLOSSARY → Split-off, Linked refund)
// ---------------------------------------------------------------------------

/** Reads the transaction's month, lets `change` replace it, and writes the month back. */
const changeTransaction = (
  budget: UnlockedBudget,
  ref: BudgetTransactionRef,
  change: (stored: ResolvedTransaction) => ResolvedTransaction,
) =>
  runTransaction(fb.firestore, async (transaction) => {
    const months = await readMonths(transaction, budget, [slotOf(ref)]);
    const { month, index, stored } = locateOrThrow(months, slotOf(ref), ref.id);
    month.transactions[index] = change(stored);
    await writeMonths(transaction, budget, months);
  });

const splitOffOrThrow = (stored: ResolvedTransaction, splitOffId: string) => {
  const splitOff = stored.splitOffs?.find((candidate) => candidate.id === splitOffId);
  if (!splitOff) throw new Error("planning:errors.budget.splitOffMissing");
  return splitOff;
};

/**
 * Every split-off above zero and their sum below the total, or equal to it once a refund split-off takes the rest
 * (a purchase refunded in full) (`errors.budget.splitOffsTooLarge`).
 */
const checkSplitOffs = <T extends Pick<BudgetTransaction, "amount" | "splitOffs">>(stored: T) => {
  if (!splitOffsFit(stored)) throw splitOffsTooLarge();
  return stored;
};

/** While an income's rest is a linked refund, its parts keep their amounts: the purchase holds that rest. */
const checkRestUnlocked = (stored: Pick<BudgetTransaction, "refundOf">) => {
  if (stored.refundOf) throw linkedLocked();
};

/** Splits off part of a transaction (own amount, category and note); the transaction keeps the rest. */
export const addBudgetSplitOff = async (
  budget: UnlockedBudget,
  ref: BudgetTransactionRef,
  input: BudgetSplitOffInput,
): Promise<BudgetSplitOff> => {
  const splitOff: BudgetSplitOff = { id: crypto.randomUUID(), ...input, excluded: false };
  await changeTransaction(budget, ref, (stored) => {
    checkRestUnlocked(stored);
    return checkSplitOffs({ ...stored, splitOffs: [...(stored.splitOffs ?? []), splitOff] });
  });
  return splitOff;
};

/** Edits or excludes / restores a split-off. A refund split-off keeps its amount and stays excluded. */
export const updateBudgetSplitOff = (
  budget: UnlockedBudget,
  ref: BudgetTransactionRef,
  splitOffId: string,
  patch: BudgetSplitOffPatch,
): Promise<void> =>
  changeTransaction(budget, ref, (stored) => {
    const current = splitOffOrThrow(stored, splitOffId);
    const amountChanges = patch.amount !== undefined && patch.amount !== current.amount;
    if (amountChanges) checkRestUnlocked(stored);
    if (current.refund && (amountChanges || patch.excluded === false)) throw linkedLocked();
    return checkSplitOffs({
      ...stored,
      splitOffs: (stored.splitOffs ?? []).map((splitOff) => (splitOff.id === splitOffId ? { ...splitOff, ...patch } : splitOff)),
    });
  });

/** Removes a split-off: its amount returns to the transaction. A refund split-off is unlinked (the refund counts again). */
export const removeBudgetSplitOff = async (
  budget: UnlockedBudget,
  ref: BudgetTransactionRef,
  splitOffId: string,
): Promise<void> => {
  await runTransaction(fb.firestore, async (transaction) => {
    const months = await readMonths(transaction, budget, [slotOf(ref)]);
    const { month, index, stored } = locateOrThrow(months, slotOf(ref), ref.id);
    const { refund } = splitOffOrThrow(stored, splitOffId);
    checkRestUnlocked(stored);
    if (refund) await readMoreMonths(transaction, budget, months, [linkSlot(refund)]);

    month.transactions[index] = refund
      ? dropRefundSplitOff(stored, splitOffId)
      : { ...stored, splitOffs: (stored.splitOffs ?? []).filter((splitOff) => splitOff.id !== splitOffId) };
    if (refund) detach(months, { target: refund, sourceId: ref.id, side: "refund" });
    const recurring = refund ? await syncRecurring(transaction, budget, months, linkedDays(months, [refund])) : [];
    await writeMonths(transaction, budget, months);
    await writeRecurringLists(transaction, budget, recurring);
  });
};

/**
 * Links an incoming refund to a purchase (or one of its split-offs): the refund's amount (`input.amount`, in the
 * purchase's currency) is split off the purchase as an excluded refund split-off under the same category, and the
 * refund (of an income already split: what is left of it) is excluded. Fails with `errors.budget.refundNotAllowed` unless the refund is income, relevant, not linked,
 * and at most what is left of the purchase / the split-off (a whole refund zeroes it). Both months (any months and
 * accounts) are written in one transaction.
 */
export const linkBudgetRefund = async (
  budget: UnlockedBudget,
  { purchase, splitOffId, refund, amount }: BudgetRefundLinkInput,
): Promise<void> => {
  await runTransaction(fb.firestore, async (transaction) => {
    const months = await readMonths(transaction, budget, [slotOf(purchase), slotOf(refund)]);
    const bought = locateOrThrow(months, slotOf(purchase), purchase.id);
    const returned = locateOrThrow(months, slotOf(refund), refund.id);
    const purchaseTx: BudgetTransaction = { ...bought.stored, accountId: purchase.accountId };
    const parent = splitOffId === undefined ? undefined : splitOffOrThrow(bought.stored, splitOffId);

    // Linked refunds stay within one shared account (its exclusion applies to every member, ADR 0003 §6)
    const crossesShared =
      purchase.accountId !== refund.accountId && (bought.month.memberIds.length > 1 || returned.month.memberIds.length > 1);
    const allowed =
      !crossesShared &&
      purchaseTx.type === "expense" &&
      !purchaseTx.excluded &&
      !parent?.excluded &&
      returned.stored.type === "income" &&
      !returned.stored.excluded &&
      !returned.stored.refundOf &&
      refundFits(amount, refundRoom(purchaseTx, splitOffId));
    if (!allowed) throw new Error("planning:errors.budget.refundNotAllowed");

    const refundSplitOff: BudgetSplitOff = {
      id: crypto.randomUUID(),
      amount,
      categoryId: parent ? parent.categoryId : purchaseTx.categoryId,
      note: returned.stored.payee,
      excluded: true,
      refund: linkRefOf(refund),
      ...(parent && { parentSplitOffId: parent.id }),
    };
    bought.month.transactions[bought.index] = {
      ...bought.stored,
      splitOffs: [
        ...(bought.stored.splitOffs ?? []).map((splitOff) =>
          splitOff.id === parent?.id ? { ...splitOff, amount: splitOff.amount - amount } : splitOff,
        ),
        refundSplitOff,
      ],
    };
    returned.month.transactions[returned.index] = {
      ...returned.stored,
      excluded: true,
      refundOf: { ...linkRefOf(purchase), splitOffId: refundSplitOff.id },
    };
    // An excluded refund no longer matches a recurring occurrence
    const recurring = await syncRecurring(transaction, budget, months, [refund]);
    await writeMonths(transaction, budget, months);
    await writeRecurringLists(transaction, budget, recurring);
  });
};

/**
 * Unlinks a refund: its refund split-off leaves the purchase (the amount returns) and the refund counts again.
 * `refund` is where the refund is stored (the row's own place, or a refund split-off's `refund`).
 */
export const unlinkBudgetRefund = async (budget: UnlockedBudget, refund: BudgetLinkRef): Promise<void> => {
  await runTransaction(fb.firestore, async (transaction) => {
    const months = await readMonths(transaction, budget, [linkSlot(refund)]);
    const returned = locate(months, linkSlot(refund), refund.transactionId);
    if (!returned) throw missingTransaction();
    const { refundOf } = returned.stored;
    if (!refundOf) return;
    await readMoreMonths(transaction, budget, months, [linkSlot(refundOf)]);

    returned.month.transactions[returned.index] = releaseRefund(returned.stored);
    detach(months, { target: refundOf, sourceId: refund.transactionId, side: "purchase", splitOffId: refundOf.splitOffId });
    // A released refund counts again and may match a recurring occurrence
    const recurring = await syncRecurring(transaction, budget, months, [
      { accountId: refund.accountId, date: returned.stored.date },
    ]);
    await writeMonths(transaction, budget, months);
    await writeRecurringLists(transaction, budget, recurring);
  });
};

// ---------------------------------------------------------------------------
// Recurring transactions: one encrypted document per account, its matches kept in step with its months
// ---------------------------------------------------------------------------

type RecurringRead = ReadItem<StoredBudgetRecurring, Omit<BudgetRecurring, "accountId">>;

/**
 * An account's `budget_recurring` document, decrypted for the viewer: its recurring transactions (resolved per member,
 * as months are), the viewer's dismissed suggestion keys (the other members' kept as they are), what was read and the
 * members it is stored for.
 */
type RecurringState = {
  list: BudgetRecurring[];
  dismissedKeys: string[];
  otherDismissedKeys: Record<string, string[]>;
  read: RecurringRead[];
  memberIds: string[];
};

const decryptRecurring = async (
  budget: UnlockedBudget,
  data: BudgetRecurringDoc,
  viewer: ViewerSource,
): Promise<RecurringState> => {
  const { accountId, memberIds } = data;
  const accountKey = await getAccountKey(budget, accountId);
  const { recurring, memberDismissedKeys = {} } = await decryptJson<BudgetRecurringPayload>(
    data.payload.toUint8Array(),
    accountKey,
    paths.recurring(accountId),
  );
  const { [budget.uid]: dismissedKeys = [], ...otherDismissedKeys } = memberDismissedKeys;
  const who = recurringNeedsGuess(recurring, budget.uid) ? await viewer() : ownEntriesOnly(budget.uid);
  const read = recurring.map((stored) => ({ stored, resolved: resolveRecurring(stored, who) }));
  return {
    list: read.map(({ resolved }) => ({ ...resolved, accountId })),
    dismissedKeys,
    otherDismissedKeys,
    read,
    memberIds,
  };
};

/** The account's state; empty (stored for the account's members) when it has no document yet. */
const readRecurring = async (transaction: Transaction, budget: UnlockedBudget, accountId: string): Promise<RecurringState> => {
  const data = (await transaction.get(refs.recurring(accountId))).data();
  if (data) return decryptRecurring(budget, data, viewerIn(transaction, budget));
  return {
    list: [],
    dismissedKeys: [],
    otherDismissedKeys: {},
    read: [],
    memberIds: await accountMemberIds(transaction, accountId),
  };
};

/**
 * Encrypts and writes an account's recurring transactions with its dismissed suggestion keys (deletes the document
 * once it holds neither). Only the viewer's own entries change (`storeRecurring`).
 */
const writeRecurring = async (
  transaction: Transaction,
  budget: UnlockedBudget,
  accountId: string,
  { list, dismissedKeys, otherDismissedKeys, read, memberIds }: RecurringState,
) => {
  const ref = refs.recurring(accountId);
  // Each member's own keys; a member no longer on the account keeps none
  const memberDismissedKeys = Object.fromEntries(
    Object.entries({ ...otherDismissedKeys, [budget.uid]: dismissedKeys }).filter(
      ([uid, keys]) => memberIds.includes(uid) && keys.length > 0,
    ),
  );
  if (list.length === 0 && Object.keys(memberDismissedKeys).length === 0) {
    transaction.delete(ref);
    return;
  }

  const readById = new Map(read.map((item) => [item.stored.id, item]));
  const payload: BudgetRecurringPayload = {
    recurring: list.map(({ accountId: _accountId, ...next }) => storeRecurring(next, readById.get(next.id), budget.uid)),
    ...(Object.keys(memberDismissedKeys).length > 0 && { memberDismissedKeys }),
  };
  const sealed = await encryptJson(payload, await getAccountKey(budget, accountId), paths.recurring(accountId));
  // Same 1 MiB document limit as a month
  if (sealed.byteLength > MAX_MONTH_PAYLOAD_BYTES) throw new Error("planning:errors.budget.recurringTooLarge");

  const recurringDoc: BudgetRecurringDoc = { accountId, memberIds, payload: toBytes(sealed) };
  transaction.set(ref, recurringDoc);
};

type RecurringList = RecurringState & { accountId: string };

const writeRecurringLists = (transaction: Transaction, budget: UnlockedBudget, lists: RecurringList[]) =>
  Promise.all(lists.map(({ accountId, ...state }) => writeRecurring(transaction, budget, accountId, state)));

/**
 * Re-matches the account's occurrences due in `window` against its transactions dated within 7 days of it: the
 * months this write already holds (with its changes) and the others read here. Reads only.
 */
const rematchAccount = async (
  transaction: Transaction,
  budget: UnlockedBudget,
  months: LoadedMonths,
  accountId: string,
  list: BudgetRecurring[],
  window: { from: string; to: string },
): Promise<BudgetRecurring[]> => {
  const slots = monthsBetween(
    monthOfDate(shiftDay(window.from, -MATCH_WINDOW_DAYS)),
    monthOfDate(shiftDay(window.to, MATCH_WINDOW_DAYS)),
  ).map((month): MonthSlot => ({ accountId, month }));
  const pool = await Promise.all(
    slots.map(async (slot) => {
      const stored =
        months.get(slotId(slot))?.transactions ??
        (await readMonth(transaction, budget, slot.accountId, slot.month)).transactions;
      return stored.map((transactionInMonth): BudgetTransaction => ({ ...transactionInMonth, accountId }));
    }),
  );
  return rematchRecurring(list, pool.flat(), window);
};

/**
 * Excludes the matched transactions (#264: they are new matches of an excluded recurring transaction) in `months`,
 * reading the account's months this write does not hold yet into it, so the caller's `writeMonths` stores them. Reads
 * only; a month is added only when one of its transactions changes, and a match whose transaction is gone is skipped.
 */
const excludeMatched = async (
  transaction: Transaction,
  budget: UnlockedBudget,
  months: LoadedMonths,
  accountId: string,
  matches: BudgetRecurringMatch[],
) => {
  const bySlot = new Map<string, { slot: MonthSlot; ids: Set<string> }>();
  for (const { transactionId, date } of matches) {
    const slot = slotOf({ accountId, date });
    const entry = bySlot.get(slotId(slot)) ?? { slot, ids: new Set<string>() };
    entry.ids.add(transactionId);
    bySlot.set(slotId(slot), entry);
  }
  await Promise.all(
    [...bySlot.values()].map(async ({ slot, ids }) => {
      const month = months.get(slotId(slot)) ?? { slot, ...(await readMonth(transaction, budget, accountId, slot.month)) };
      if (!month.transactions.some((stored) => ids.has(stored.id) && !stored.excluded)) return;
      month.transactions = month.transactions.map((stored) => (ids.has(stored.id) ? { ...stored, excluded: true } : stored));
      months.set(slotId(slot), month);
    }),
  );
};

/**
 * Keeps the matches in step with a write to month documents: for each account with recurring transactions, the
 * occurrences due within 7 days of a touched day (the old and new day of every added, edited, moved or deleted
 * transaction) are re-matched. Reads only, so it runs before the write's first write; returns the changed lists.
 */
const syncRecurring = async (
  transaction: Transaction,
  budget: UnlockedBudget,
  months: LoadedMonths,
  touched: Pick<BudgetTransaction, "accountId" | "date">[],
): Promise<RecurringList[]> => {
  const daysByAccount = new Map<string, string[]>();
  for (const { accountId, date } of touched) daysByAccount.set(accountId, [...(daysByAccount.get(accountId) ?? []), date]);

  const lists = await Promise.all(
    [...daysByAccount].map(async ([accountId, days]): Promise<RecurringList | null> => {
      const state = await readRecurring(transaction, budget, accountId);
      const { list } = state;
      if (list.length === 0) return null;

      const sorted = [...days].sort();
      const window = {
        from: shiftDay(sorted[0], -MATCH_WINDOW_DAYS),
        to: shiftDay(sorted[sorted.length - 1], MATCH_WINDOW_DAYS),
      };
      const next = await rematchAccount(transaction, budget, months, accountId, list, window);
      await excludeMatched(transaction, budget, months, accountId, newMatchesToExclude(list, next));
      return JSON.stringify(next) === JSON.stringify(list) ? null : { ...state, accountId, list: next };
    }),
  );
  return lists.filter((list): list is RecurringList => list !== null);
};

/**
 * Every recurring transaction of the user's accounts, oldest first, and each account's dismissed Recurring suggestion
 * keys (detection input).
 */
export const getBudgetRecurring = async (budget: UnlockedBudget): Promise<BudgetRecurringData> => {
  const snapshot = await getDocs(query(refs.allRecurring(), where("memberIds", "array-contains", budget.uid)));
  const viewer = viewerSource(budget, readDoc);
  const states = await Promise.all(
    snapshot.docs.map(async (recurringDoc) => {
      const data = recurringDoc.data();
      return { accountId: data.accountId, ...(await decryptRecurring(budget, data, viewer)) };
    }),
  );
  return {
    recurring: states.flatMap(({ list }) => list).sort((a, b) => a.createdAt - b.createdAt),
    dismissedKeys: Object.fromEntries(
      states.filter(({ dismissedKeys }) => dismissedKeys.length > 0).map(({ accountId, dismissedKeys }) => [accountId, dismissedKeys]),
    ),
    sources: Object.fromEntries(states.flatMap(({ read }) => Object.entries(sourcesOf(read, budget.uid)))),
  };
};

/** By recurring id: the source transactions of the recurring transactions the viewer has no entry for (#326). */
const sourcesOf = (read: RecurringRead[], uid: string): Record<string, BudgetRecurringMatch> =>
  Object.fromEntries(
    read.flatMap(({ stored }) => {
      const source = recurringSource(stored, uid);
      return source ? [[stored.id, source]] : [];
    }),
  );

/**
 * Shared accounts (#326, ADR 0003 §6): re-matches the viewer's own entries of the recurring transactions on shared
 * accounts with the viewer's own categories, so other members' transactions get paid for them too. Run once per
 * Budget page load. Months are read through `loadMonth` only around occurrences the viewer has not got paid
 * (`syncWindow`); an account is written only when its entries changed: its recurring document (re-read in the write,
 * so another member's concurrent write is kept, and only the viewer's entries change) and the months whose
 * transactions an excluded one newly matches (#264). The month inputs are not re-read: the next sync corrects them.
 * An account that fails is reported and skipped (the next page load syncs it again).
 */
export const syncSharedRecurring = async (
  budget: UnlockedBudget,
  { data, sharedAccountIds, loadMonth }: BudgetRecurringSyncInput,
): Promise<BudgetRecurringSyncResult> => {
  const today = todayDay();
  const written = await Promise.all(
    sharedAccountIds.map(async (accountId): Promise<BudgetMonth[] | null> => {
      const list = data.recurring.filter((recurring) => recurring.accountId === accountId);
      const window = syncWindow(list, today);
      if (!window) return null;
      const pool = (await Promise.all(syncMonths(window).map(loadMonth)))
        .flat()
        .filter((transaction) => transaction.accountId === accountId);
      if (sameRecurring(syncRecurringEntries(list, data.sources, pool, window), list)) return null;

      return runTransaction(fb.firestore, async (transaction) => {
        const state = await readRecurring(transaction, budget, accountId);
        const next = syncRecurringEntries(state.list, sourcesOf(state.read, budget.uid), pool, window);
        if (sameRecurring(next, state.list)) return null;
        const months: LoadedMonths = new Map();
        await excludeMatched(transaction, budget, months, accountId, newMatchesToExclude(state.list, next));
        await writeRecurring(transaction, budget, accountId, { ...state, list: next });
        await writeMonths(transaction, budget, months);
        return [...months.values()].map(({ slot }) => slot.month);
      });
    }).map((written) =>
      // One account failing (offline, a conflict) keeps the others' writes, refetched by the caller
      written.catch((error) => {
        reportError(error);
        return null;
      }),
    ),
  );
  const changed = written.filter((months) => months !== null);
  return changed.length > 0 ? { months: [...new Set(changed.flat())] } : null;
};

/**
 * Make recurring: the transaction becomes the first occurrence of a new recurring transaction (`start` is its date),
 * and the account's later transactions up to the end of next month are matched at once. Fails with
 * `errors.budget.alreadyRecurring` when the transaction already belongs to one, with
 * `errors.budget.recurringNoOccurrence` when the rule ends before its first occurrence and with
 * `errors.budget.recurringFirstTooFar` when the first occurrence is more than 7 days after the transaction (it could
 * never stay matched to it).
 */
export const makeBudgetTransactionRecurring = async (
  budget: UnlockedBudget,
  source: BudgetTransaction,
  { pattern, end }: RepeatRuleInput,
): Promise<BudgetRecurring> => {
  const rule: RepeatRule = { pattern, start: source.date, end: resolveRepeatEnd(pattern, source.date, end) };
  const firstDue = nextOccurrence(rule, source.date);
  if (!firstDue) throw new Error("planning:errors.budget.recurringNoOccurrence");
  if (daysApart(firstDue, source.date) > MATCH_WINDOW_DAYS) throw new Error("planning:errors.budget.recurringFirstTooFar");

  const created: BudgetRecurring = {
    id: crypto.randomUUID(),
    accountId: source.accountId,
    type: source.type,
    payee: source.payee,
    categoryId: source.categoryId,
    amount: source.amount,
    currency: source.currency,
    amountMain: source.amountMain,
    rule,
    occurrences: { [firstDue]: toMatch(source) },
    createdAt: Date.now(),
  };

  return addRecurring(budget, created, [source.id]);
};

/**
 * Stores `created` in its account's list (one transaction): fails with `errors.budget.alreadyRecurring` when one of
 * `transactionIds` already belongs to a recurring transaction, and matches the account's transactions after its last
 * stored occurrence up to the end of next month at once.
 */
const addRecurring = (budget: UnlockedBudget, created: BudgetRecurring, transactionIds: string[]): Promise<BudgetRecurring> =>
  runTransaction(fb.firestore, async (transaction) => {
    const state = await readRecurring(transaction, budget, created.accountId);
    const list = await appendRecurring(transaction, budget, new Map(), state.list, created, transactionIds);
    await writeRecurring(transaction, budget, created.accountId, { ...state, list });
    return list[list.length - 1];
  });

/**
 * `list` with `created` appended (reads only): fails with `errors.budget.alreadyRecurring` when one of `transactionIds`
 * already belongs to a recurring transaction, and matches the account's transactions after `created`'s last stored
 * occurrence up to the end of next month (`months`: the ones this write already holds).
 */
const appendRecurring = async (
  transaction: Transaction,
  budget: UnlockedBudget,
  months: LoadedMonths,
  list: BudgetRecurring[],
  created: BudgetRecurring,
  transactionIds: string[],
): Promise<BudgetRecurring[]> => {
  const taken = recurringTransactionIds(list);
  if (transactionIds.some((id) => taken.has(id))) throw new Error("planning:errors.budget.alreadyRecurring");

  const lastDue = Object.keys(created.occurrences).sort().at(-1) ?? created.rule.start;
  const from = shiftDay(lastDue, 1);
  return rematchAccount(transaction, budget, months, created.accountId, [...list, created], {
    from,
    to: endOfNextMonth(from > todayDay() ? from : todayDay()),
  });
};

/**
 * Import → Recurring?: the changed lists (`synced`) with each `created` recurring transaction appended to its
 * account's list (reads only, one account after another so two of the same account both land).
 */
const withCreatedRecurring = async (
  transaction: Transaction,
  budget: UnlockedBudget,
  months: LoadedMonths,
  synced: RecurringList[],
  toCreate: { created: BudgetRecurring; group: BudgetTransaction[] }[],
): Promise<RecurringList[]> => {
  const lists = new Map(synced.map((state) => [state.accountId, state]));
  for (const { created, group } of toCreate) {
    const { accountId } = created;
    const state = lists.get(accountId) ?? { accountId, ...(await readRecurring(transaction, budget, accountId)) };
    const ids = group.map(({ id }) => id);
    lists.set(accountId, { ...state, list: await appendRecurring(transaction, budget, months, state.list, created, ids) });
  }
  return [...lists.values()];
};

/**
 * Recurring tab → Add as recurring: a recurring transaction from a Recurring suggestion's transactions
 * (`recurringFromGroup`: the oldest one starts the rule, the newest one gives the category, each is stored as the
 * occurrence nearest to it), then the account's later transactions are matched as in Make recurring. Fails with
 * `errors.budget.alreadyRecurring`, `errors.budget.recurringNoOccurrence` or `errors.budget.recurringFirstTooFar`.
 */
export const addBudgetRecurringFromSuggestion = (
  budget: UnlockedBudget,
  transactions: BudgetTransaction[],
  rule: RepeatRuleInput,
): Promise<BudgetRecurring> =>
  addRecurring(
    budget,
    recurringFromGroup(transactions, rule, { id: crypto.randomUUID(), createdAt: Date.now() }),
    transactions.map(({ id }) => id),
  );

/**
 * Recurring tab → Not recurring: stores the suggestion's grouping key in its account's `budget_recurring` document
 * (created when the account has none yet), so the suggestion never comes back.
 */
export const dismissBudgetRecurringSuggestion = (
  budget: UnlockedBudget,
  { accountId, key }: BudgetRecurringDismissInput,
): Promise<void> =>
  runTransaction(fb.firestore, async (transaction) => {
    const state = await readRecurring(transaction, budget, accountId);
    if (state.dismissedKeys.includes(key)) return;
    await writeRecurring(transaction, budget, accountId, { ...state, dismissedKeys: [...state.dismissedKeys, key] });
  });

/**
 * Reads the account's list, applies `change` to the recurring transaction `ref` and writes the result, with the
 * transactions it newly matched to an excluded recurring transaction excluded (#264).
 */
const changeRecurring = (
  budget: UnlockedBudget,
  { id, accountId }: BudgetRecurringRef,
  change: (recurring: BudgetRecurring, list: BudgetRecurring[], transaction: Transaction) => Promise<BudgetRecurring[]>,
): Promise<void> =>
  runTransaction(fb.firestore, async (transaction) => {
    const state = await readRecurring(transaction, budget, accountId);
    const recurring = state.list.find((candidate) => candidate.id === id);
    if (!recurring) throw new Error("planning:errors.budget.recurringMissing");
    const list = await change(recurring, state.list, transaction);
    const months: LoadedMonths = new Map();
    await excludeMatched(transaction, budget, months, accountId, newMatchesToExclude(state.list, list));
    await writeRecurring(transaction, budget, accountId, { ...state, list });
    await writeMonths(transaction, budget, months);
  });

/**
 * Recurring tab → Exclude / Include (#264), for the viewer only. Excluding also excludes every transaction matched to
 * it (and later ones as they match); including changes no transaction.
 */
export const setBudgetRecurringExcluded = (
  budget: UnlockedBudget,
  ref: BudgetRecurringRef,
  excluded: boolean,
): Promise<void> =>
  changeRecurring(budget, ref, async (recurring, list) => {
    const { excluded: _excluded, ...rest } = recurring;
    const next: BudgetRecurring = excluded ? { ...rest, excluded: true } : rest;
    return list.map((candidate) => (candidate.id === ref.id ? next : candidate));
  });

/**
 * Recurring tab → Category (#232), for the viewer only (each member categorizes in their own tree). The Planner counts
 * its expected amount under the new category; transactions already matched keep their own category.
 */
export const setBudgetRecurringCategory = (
  budget: UnlockedBudget,
  ref: BudgetRecurringRef,
  categoryId: string | null,
): Promise<void> =>
  changeRecurring(budget, ref, async (recurring, list) =>
    list.map((candidate) => (candidate.id === ref.id ? { ...recurring, categoryId } : candidate)),
  );

/**
 * Edit rule: the new rule applies from today (its `start`). Matches due before its next due date stay as history;
 * later matches are dropped and the occurrences up to the end of next month (or the last dropped match) re-matched,
 * so a transaction no longer on the rule can match another recurring transaction.
 */
export const updateBudgetRecurringRule = (
  budget: UnlockedBudget,
  ref: BudgetRecurringRef,
  { pattern, end }: RepeatRuleInput,
): Promise<void> =>
  changeRecurring(budget, ref, async (recurring, list, transaction) => {
    const start = todayDay();
    const rule: RepeatRule = { pattern, start, end: resolveRepeatEnd(pattern, start, end) };
    const firstDue = nextOccurrence(rule, start);
    const history = Object.fromEntries(
      Object.entries(recurring.occurrences).filter(([dueDate]) => firstDue === null || dueDate < firstDue),
    );
    const edited = list.map((candidate) => (candidate.id === ref.id ? { ...recurring, rule, occurrences: history } : candidate));
    if (!firstDue) return edited;
    const lastStored = Object.keys(recurring.occurrences).sort().at(-1) ?? firstDue;
    const to = endOfNextMonth(firstDue) > lastStored ? endOfNextMonth(firstDue) : lastStored;
    return rematchAccount(transaction, budget, new Map(), ref.accountId, edited, { from: firstDue, to });
  });

/** Stop: nothing is due from today on (an earlier end stays); paid occurrences stay. */
export const stopBudgetRecurring = (budget: UnlockedBudget, ref: BudgetRecurringRef): Promise<void> =>
  changeRecurring(budget, ref, async (recurring, list) => {
    const yesterday = shiftDay(todayDay(), -1);
    const { end } = recurring.rule;
    const date = end.type !== "never" && end.date < yesterday ? end.date : yesterday;
    return list.map((candidate) =>
      candidate.id === ref.id ? { ...recurring, rule: { ...recurring.rule, end: { type: "until", date } } } : candidate,
    );
  });

/**
 * Deletes the recurring transaction; its matched transactions stay as they are. The document is deleted with the
 * last one unless it still holds dismissed suggestion keys.
 */
export const deleteBudgetRecurring = (budget: UnlockedBudget, ref: BudgetRecurringRef): Promise<void> =>
  changeRecurring(budget, ref, async (_recurring, list) => list.filter((candidate) => candidate.id !== ref.id));

/**
 * Planner → Link: matches an unpaid occurrence to one of the account's transactions by hand. The link stays while
 * the transaction exists, whatever automatic matching would pick. Fails with `errors.budget.occurrenceAlreadyPaid`,
 * `errors.budget.alreadyMatched` (the transaction belongs to another occurrence) or `errors.budget.transactionMissing`.
 */
export const linkBudgetRecurringOccurrence = (
  budget: UnlockedBudget,
  ref: BudgetRecurringRef,
  { dueDate, transaction: { id, date } }: BudgetOccurrenceLinkInput,
): Promise<void> =>
  changeRecurring(budget, ref, async (recurring, list, transaction) => {
    if (recurring.occurrences[dueDate]) throw new Error("planning:errors.budget.occurrenceAlreadyPaid");
    if (recurringTransactionIds(list).has(id)) throw new Error("planning:errors.budget.alreadyMatched");
    const { transactions } = await readMonth(transaction, budget, ref.accountId, monthOfDate(date));
    const stored = transactions.find((candidate) => candidate.id === id);
    if (!stored) throw missingTransaction();

    const { [dueDate]: unlinkedHere = [], ...unlinked } = recurring.unlinked ?? {};
    const kept = unlinkedHere.filter((transactionId) => transactionId !== id);
    const linked: BudgetRecurring = {
      ...recurring,
      occurrences: { ...recurring.occurrences, [dueDate]: { ...toMatch({ ...stored, accountId: ref.accountId }), manual: true } },
      unlinked: kept.length > 0 ? { ...unlinked, [dueDate]: kept } : unlinked,
    };
    return list.map((candidate) => (candidate.id === ref.id ? linked : candidate));
  });

/**
 * Planner → Unlink: the occurrence is unpaid again, and automatic matching never gives it that transaction again
 * (it may still match another one).
 */
export const unlinkBudgetRecurringOccurrence = (
  budget: UnlockedBudget,
  ref: BudgetRecurringRef,
  dueDate: string,
): Promise<void> =>
  changeRecurring(budget, ref, async (recurring, list) => {
    const { [dueDate]: match, ...occurrences } = recurring.occurrences;
    if (!match) return list;
    const unlinked = {
      ...recurring.unlinked,
      [dueDate]: [...(recurring.unlinked?.[dueDate] ?? []), match.transactionId],
    };
    return list.map((candidate) => (candidate.id === ref.id ? { ...recurring, occurrences, unlinked } : candidate));
  });

// ---------------------------------------------------------------------------
// Plans: one encrypted document per user and planned month
// ---------------------------------------------------------------------------

const decryptPlan = async (budget: UnlockedBudget, data: BudgetPlanDoc): Promise<BudgetPlan> => {
  const payload = await decryptJson<BudgetPlanPayload>(
    data.payload.toUint8Array(),
    budget.userKey,
    paths.plan(budget.uid, data.month),
  );
  return { month: data.month, ...payload };
};

/** Encrypts and writes the month's plan (`ownerId` is the caller). */
const writePlan = async (transaction: Transaction, budget: UnlockedBudget, plan: BudgetPlan) => {
  const payload: BudgetPlanPayload = {
    limits: plan.limits,
    plannedIncome: plan.plannedIncome,
    dismissedRecurring: plan.dismissedRecurring,
  };
  const planDoc: BudgetPlanDoc = {
    ownerId: budget.uid,
    month: plan.month,
    payload: toBytes(await encryptJson(payload, budget.userKey, paths.plan(budget.uid, plan.month))),
    updatedAt: Date.now(),
  };
  transaction.set(refs.plan(budget.uid, plan.month), planDoc);
};

/** The latest plan of a month before `month` (Copy from <last planned month>), or `null` when there is none. */
export const getLastBudgetPlanBefore = async (budget: UnlockedBudget, month: BudgetMonth): Promise<BudgetPlan | null> => {
  const snapshot = await getDocs(
    query(refs.plans(), where("ownerId", "==", budget.uid), where("month", "<", month), orderBy("month", "desc"), limit(1)),
  );
  const [last] = snapshot.docs;
  return last ? decryptPlan(budget, last.data()) : null;
};

/**
 * Starts a month's plan (Copy from <last planned month> / Start empty, with the prefill limits). Fails with
 * `errors.budget.planAlreadyStarted` when the month got a plan meanwhile (e.g. on another device).
 */
export const startBudgetPlan = (budget: UnlockedBudget, plan: BudgetPlan): Promise<BudgetPlan> =>
  runTransaction(fb.firestore, async (transaction) => {
    const stored = await transaction.get(refs.plan(budget.uid, plan.month));
    if (stored.exists()) throw new Error("planning:errors.budget.planAlreadyStarted");
    await writePlan(transaction, budget, plan);
    return plan;
  });

/** Dismisses a recurring transaction's missing-limit banner in that month only (stored in its plan). */
export const dismissBudgetPlanRecurring = (
  budget: UnlockedBudget,
  { month, recurringId }: { month: BudgetMonth; recurringId: string },
): Promise<BudgetPlan> =>
  runTransaction(fb.firestore, async (transaction) => {
    const stored = (await transaction.get(refs.plan(budget.uid, month))).data();
    if (!stored) throw new Error("planning:errors.budget.planMissing");
    const plan = await decryptPlan(budget, stored);
    const next: BudgetPlan = { ...plan, dismissedRecurring: [...new Set([...(plan.dismissedRecurring ?? []), recurringId])] };
    await writePlan(transaction, budget, next);
    return next;
  });

/** The month's plan, or `null` when the month has none yet. */
export const getBudgetPlan = async (budget: UnlockedBudget, month: BudgetMonth): Promise<BudgetPlan | null> => {
  const data = (await getDoc(refs.plan(budget.uid, month))).data();
  return data ? decryptPlan(budget, data) : null;
};

/**
 * Sets or removes one limit (expense category) or planned income (income category) of a month, creating the month's
 * plan on its first amount. Returns the plan as saved.
 */
export const setBudgetPlanAmount = (
  budget: UnlockedBudget,
  { month, type, categoryId, amount }: BudgetPlanAmountInput,
): Promise<BudgetPlan> =>
  runTransaction(fb.firestore, async (transaction) => {
    const ref = refs.plan(budget.uid, month);
    const stored = (await transaction.get(ref)).data();
    const plan = stored ? await decryptPlan(budget, stored) : { month, limits: {}, plannedIncome: {} };

    const tree = await readCategories(transaction, budget);

    const field = type === "expense" ? "limits" : "plannedIncome";
    const { [categoryId]: _removed, ...kept } = plan[field];
    const changed: BudgetPlan = { ...plan, [field]: amount === null ? kept : { ...kept, [categoryId]: amount } };
    // Limits of deleted categories drop out on the plan's next save
    const next = pruneDeletedCategories(changed, tree);

    await writePlan(transaction, budget, next);
    return next;
  });

// ---------------------------------------------------------------------------
// Category tree (Settings → Categories): one encrypted document per user
// ---------------------------------------------------------------------------

const categoryMissing = () => new Error("planning:errors.budget.categoryMissing");

const readCategories = async (transaction: Transaction, budget: UnlockedBudget): Promise<BudgetCategoryTree> => {
  const data = (await transaction.get(refs.categories(budget.uid))).data();
  if (!data) throw categoryMissing();
  return decryptCategories(budget, data);
};

const writeCategories = async (transaction: Transaction, { uid, userKey }: UnlockedBudget, tree: BudgetCategoryTree) => {
  const categoriesDoc: BudgetCategoriesDoc = {
    payload: toBytes(await encryptJson(tree, userKey, paths.categories(uid))),
    updatedAt: Date.now(),
  };
  transaction.set(refs.categories(uid), categoriesDoc);
};

/**
 * Applies one edit (add, rename, icon / colour, reorder; `utils/categoryTree`) to the stored tree in a transaction, so
 * an edit made on another device meanwhile is kept. Returns the tree as saved. Deleting goes through
 * `deleteBudgetCategory`, which also moves what uses the category.
 */
export const updateBudgetCategories = (
  budget: UnlockedBudget,
  change: BudgetCategoryTreeChange,
): Promise<BudgetCategoryTree> =>
  runTransaction(fb.firestore, async (transaction) => {
    const tree = await readCategories(transaction, budget);
    const next = change(tree);
    if (next !== tree) await writeCategories(transaction, budget, next);
    return next;
  });

/**
 * Settings → Security → Categories and rules backup, Import: replaces the user's category tree and / or rules with
 * a backup's (`utils/budgetBackup`), whichever it holds, in one transaction. Transactions keep their category ids:
 * one the new tree lacks shows as Uncategorized.
 */
export const restoreBudgetCategoriesAndRules = (
  budget: UnlockedBudget,
  { categories, rules }: { categories?: BudgetCategoryTree; rules?: BudgetRule[] },
): Promise<void> =>
  runTransaction(fb.firestore, async (transaction) => {
    if (categories) await writeCategories(transaction, budget, categories);
    if (rules) await writeRules(transaction, budget, rules);
  });

/** Every month document of the user's accounts (all months; for a category's usage). */
const allMonthsQuery = (uid: string) => query(refs.months(), where("memberIds", "array-contains", uid));

/**
 * How many transactions use the categories (a transaction counts once, also when only a split-off uses one).
 * Decrypts every month of every account; for the delete confirmation.
 */
export const countBudgetCategoryTransactions = async (budget: UnlockedBudget, categoryIds: string[]): Promise<number> => {
  const ids = new Set(categoryIds);
  const snapshot = await getDocs(allMonthsQuery(budget.uid));
  const viewer = viewerSource(budget, readDoc);
  const counts = await Promise.all(
    snapshot.docs.map(async (monthDoc) => {
      const { transactions } = await openMonth(budget, monthDoc.data(), viewer);
      return transactions.filter((stored) => usesCategory(stored, ids)).length;
    }),
  );
  return counts.reduce((sum, count) => sum + count, 0);
};

/**
 * One account's part of a category delete: its months and recurring transactions on a deleted category move to the
 * replacement (or lose their category), all in one transaction. Only changed documents are written.
 */
const reassignAccount = (
  budget: UnlockedBudget,
  accountId: string,
  months: BudgetMonth[],
  deletedIds: ReadonlySet<string>,
  replacementId: string | null,
) =>
  runTransaction(fb.firestore, async (transaction) => {
    const loaded = await readMonths(
      transaction,
      budget,
      months.map((month) => ({ accountId, month })),
    );
    const recurringState = await readRecurring(transaction, budget, accountId);
    const recurring = recurringState.list;

    const changed: LoadedMonths = new Map();
    for (const [id, month] of loaded) {
      const next = month.transactions.map((stored) => reassignTransaction(stored, deletedIds, replacementId));
      if (next.some((stored, index) => stored !== month.transactions[index])) {
        changed.set(id, { ...month, transactions: next });
      }
    }
    // Moved with its transactions, so its matches (same category) keep holding
    const movesRecurring = recurring.some(({ categoryId }) => isOneOf(deletedIds, categoryId));

    await writeMonths(transaction, budget, changed);
    if (movesRecurring) {
      const next = recurring.map((item) =>
        isOneOf(deletedIds, item.categoryId) ? { ...item, categoryId: replacementId } : item,
      );
      await writeRecurring(transaction, budget, accountId, { ...recurringState, list: next });
    }
  });

/**
 * Deletes a category (with its subcategories) or a subcategory (`BudgetCategoryDeleteInput`). First, per account in
 * one transaction each, its transactions, split-offs and recurring transactions move to the replacement or lose their
 * category (transactions also become unconfirmed); then the tree and the rules (repointed, or deleted without a
 * replacement) are written in one transaction. A failure part-way leaves the category in place, so the delete can be
 * retried. Limits on it drop out of plans on their next save (`setBudgetPlanAmount`). Returns the tree as saved.
 */
export const deleteBudgetCategory = async (
  budget: UnlockedBudget,
  { type, categoryId, replacementId }: BudgetCategoryDeleteInput,
): Promise<BudgetCategoryTree> => {
  const tree = await getBudgetCategories(budget);
  const deletedIds = new Set(tree ? categoryIdsOf(tree, { type, categoryId }) : []);
  const replacementValid =
    replacementId === null ||
    (tree !== null && !deletedIds.has(replacementId) && categoryIdsOf(tree, { type, categoryId: replacementId }).length > 0);
  if (deletedIds.size === 0 || !replacementValid) throw categoryMissing();

  const [months, recurring] = await Promise.all([
    getDocs(allMonthsQuery(budget.uid)),
    getDocs(query(refs.allRecurring(), where("memberIds", "array-contains", budget.uid))),
  ]);
  const monthsByAccount = new Map<string, BudgetMonth[]>(recurring.docs.map((item) => [item.data().accountId, []]));
  for (const monthDoc of months.docs) {
    const { accountId, month } = monthDoc.data();
    monthsByAccount.set(accountId, [...(monthsByAccount.get(accountId) ?? []), month]);
  }
  await Promise.all(
    [...monthsByAccount].map(([accountId, accountMonths]) =>
      reassignAccount(budget, accountId, accountMonths, deletedIds, replacementId),
    ),
  );

  return runTransaction(fb.firestore, async (transaction) => {
    const current = await readCategories(transaction, budget);
    const rules = await readRules(transaction, budget);
    const next = removeCategory(current, { type, categoryId });
    await writeCategories(transaction, budget, next);
    const nextRules = reassignRules(rules, deletedIds, replacementId);
    if (nextRules !== rules) await writeRules(transaction, budget, nextRules);
    return next;
  });
};
