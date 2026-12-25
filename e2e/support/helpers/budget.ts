import { expect, type Browser, type Page } from "@playwright/test";
import i18next from "i18next";
import type {
  BudgetAccountDoc,
  BudgetAccountPayload,
  BudgetCategoriesDoc,
  BudgetCategoryTree,
  BudgetInvitationDoc,
  BudgetInvitationPayload,
  BudgetKeysDoc,
  BudgetMonthDoc,
  BudgetMonthPayload,
  BudgetPlanDoc,
  BudgetPlanPayload,
  BudgetProfileDoc,
  BudgetProfilePayload,
  BudgetPublicKeyDoc,
  BudgetRecurringDoc,
  BudgetRecurringPayload,
  StoredBudgetRecurring,
  StoredBudgetTransaction,
} from "../../../packages/planning/src/api/budget/types";
import planningEn from "../../../packages/planning/public/locales/en/planning.json";
import {
  KDF_ITERATIONS,
  decryptJson,
  derivePassphraseKey,
  deriveRecoveryKey,
  encryptJson,
  exportPublicKey,
  generateDataKey,
  generateKeyPair,
  generateRecoveryKey,
  generateSalt,
  publicKeyFingerprint,
  safetyCode,
  wrapDataKey,
  wrapForRecipient,
  wrapPrivateKey,
} from "../../../packages/planning/src/utils/budgetCrypto";
import { buildDefaultCategoryTree } from "../../../packages/planning/src/utils/defaultBudgetCategories";
import { BudgetGatePage } from "../pages/BudgetGate.page";
import { BudgetSettingsPage } from "../pages/BudgetSettings.page";
import { signIn } from "./auth";
import type { AppNotification } from "../../../packages/shared/src/api/notifications/types";
import { readDocument, readNotifications, seedDocument, uniqueId, type E2EUser, type Seed } from "./emulator";

export type SeedBudgetOptions = Pick<BudgetProfilePayload, "publicKeyPins"> & { passphrase: string; accountName: string };

/** A seeded account and the key its documents are sealed with, so a spec can seed and read its transactions. */
export type SeededAccount = { id: string; name: string; key: CryptoKey; memberIds: string[] };

/** What `seedBudget` wrote, with the keys a spec needs to seed more documents of the user or read them back. */
export type SeededBudget = {
  user: E2EUser;
  /** Display form, as the wizard shows it. */
  recoveryKey: string;
  userKey: CryptoKey;
  /** The raw public key of the budget identity (`budget_public_keys/{uid}`). */
  publicKey: Uint8Array;
  categories: BudgetCategoryTree;
  /** The main account. */
  account: SeededAccount;
};

// The browser locale of every Playwright project (en-US): what the onboarding wizard picks by default
const MAIN_CURRENCY = "USD";

const accountPath = (accountId: string) => `budget_accounts/${accountId}`;
const monthPath = (accountId: string, month: string) => `budget_months/${accountId}_${month}`;
const recurringPath = (accountId: string) => `budget_recurring/${accountId}`;

/**
 * Seeds an onboarded Budget for `user`, as `createBudget` writes it after the wizard (English default categories, one
 * main account in USD). Seeding again for the same user replaces the keys, like a reset followed by a new onboarding.
 * The budget opens locked: unlock it in the UI, with `remember: false` to leave the device unremembered as the wizard does.
 */
export const seedBudget = async (
  user: E2EUser,
  { passphrase, accountName, publicKeyPins }: SeedBudgetOptions,
): Promise<SeededBudget> => {
  const { uid } = user;
  const recoveryKey = generateRecoveryKey();
  const accountId = uniqueId("acc");
  const keysPath = `budget_keys/${uid}`;
  const profilePath = `budget_profiles/${uid}`;
  const categoriesPath = `budget_categories/${uid}`;
  const now = Date.now();

  const salt = generateSalt();
  const userKey = await generateDataKey();
  const accountKey = await generateDataKey();
  const keyPair = await generateKeyPair();
  const i18n = i18next.createInstance();
  await i18n.init({ lng: "en", ns: ["planning"], defaultNS: "planning", resources: { en: { planning: planningEn } } });
  const tree = buildDefaultCategoryTree(i18n.t);
  const rawPublicKey = await exportPublicKey(keyPair.publicKey);

  const keys: Seed<BudgetKeysDoc> = {
    salt,
    iterations: KDF_ITERATIONS,
    keyId: crypto.randomUUID(),
    passphraseWrappedKey: await wrapDataKey(userKey, await derivePassphraseKey(passphrase, salt), keysPath),
    recoveryWrappedKey: await wrapDataKey(userKey, await deriveRecoveryKey(recoveryKey), keysPath),
    wrappedPrivateKey: await wrapPrivateKey(keyPair.privateKey, userKey, keysPath),
    createdAt: now,
    updatedAt: now,
  };
  const publicKey: Seed<BudgetPublicKeyDoc> = { publicKey: rawPublicKey, createdAt: now };
  const profilePayload: BudgetProfilePayload = { fileAccountMappings: {}, publicKeyPins };
  const profile: Seed<BudgetProfileDoc> = {
    mainCurrency: MAIN_CURRENCY,
    mainAccountId: accountId,
    payload: await encryptJson(profilePayload, userKey, profilePath),
    createdAt: now,
    updatedAt: now,
  };
  const categories: Seed<BudgetCategoriesDoc> = {
    payload: await encryptJson(tree, userKey, categoriesPath),
    updatedAt: now,
  };
  const accountPayload: BudgetAccountPayload = { name: accountName };
  const account: Seed<BudgetAccountDoc> = {
    memberIds: [uid],
    ownerId: uid,
    defaultCurrency: MAIN_CURRENCY,
    wrappedKeys: { [uid]: await wrapDataKey(accountKey, userKey, accountPath(accountId)) },
    payload: await encryptJson(accountPayload, accountKey, accountPath(accountId)),
    createdAt: now,
  };

  await Promise.all([
    seedDocument(keysPath, keys),
    seedDocument(`budget_public_keys/${uid}`, publicKey),
    seedDocument(profilePath, profile),
    seedDocument(categoriesPath, categories),
    seedDocument(accountPath(accountId), account),
  ]);
  return {
    user,
    recoveryKey,
    userKey,
    publicKey: rawPublicKey,
    categories: tree,
    account: { id: accountId, name: accountName, key: accountKey, memberIds: [uid] },
  };
};

/**
 * Seeds a shared account owned by `owner` whose Co-owners are `members` (joined in that order), as if each had
 * accepted an invitation: the account key wrapped with every member's user key. Every member needs a seeded Budget
 * (all in USD, so their main currencies match). Skips the invite / accept UI for specs about what comes after it.
 */
export const seedSharedAccount = async (
  owner: SeededBudget,
  members: SeededBudget[],
  { name }: { name: string },
): Promise<SeededAccount> => {
  const id = uniqueId("acc");
  const key = await generateDataKey();
  const everyone = [owner, ...members];
  const payload: BudgetAccountPayload = { name };
  const wrappedKeys = await Promise.all(
    everyone.map(
      async ({ user, userKey }): Promise<[string, Uint8Array]> => [
        user.uid,
        await wrapDataKey(key, userKey, accountPath(id)),
      ],
    ),
  );
  const account: Seed<BudgetAccountDoc> = {
    memberIds: everyone.map(({ user }) => user.uid),
    ownerId: owner.user.uid,
    defaultCurrency: MAIN_CURRENCY,
    wrappedKeys: Object.fromEntries(wrappedKeys),
    payload: await encryptJson(payload, key, accountPath(id)),
    createdAt: Date.now(),
  };
  await seedDocument(accountPath(id), account);
  return { id, name, key, memberIds: account.memberIds };
};

/**
 * Seeds a pending invitation of `invitee` to `account` by its owner `inviter`, as `inviteToBudgetAccount` writes it
 * (without the invitee's notification). Resolves with its document path.
 */
export const seedBudgetInvitation = async (
  inviter: SeededBudget,
  account: SeededAccount,
  invitee: SeededBudget,
): Promise<string> => {
  const path = `budget_invitations/${account.id}_${invitee.user.uid}`;
  const { wrappedKey, ephemeralPublicKey } = await wrapForRecipient(
    account.key,
    invitee.publicKey,
    `${accountPath(account.id)}/${invitee.user.uid}`,
  );
  const payload: BudgetInvitationPayload = {
    name: account.name,
    defaultCurrency: MAIN_CURRENCY,
    mainCurrency: MAIN_CURRENCY,
    memberIds: account.memberIds,
  };
  const invitation: Seed<BudgetInvitationDoc> = {
    accountId: account.id,
    inviterId: inviter.user.uid,
    inviteeId: invitee.user.uid,
    wrappedAccountKey: wrappedKey,
    ephemeralPublicKey,
    payload: await encryptJson(payload, account.key, path),
    createdAt: Date.now(),
  };
  await seedDocument(path, invitation);
  return path;
};

/** A category or subcategory id of `budget`'s default expense tree, by its English name. */
export const expenseCategoryId = ({ categories }: SeededBudget, name: string): string => {
  const found = categories.expense
    .flatMap((category) => [category, ...category.subcategories])
    .find((category) => category.name === name);
  if (!found) throw new Error(`No expense category named ${name}`);
  return found.id;
};

/** A transaction in the account's currency (USD), an expense unless `type` says otherwise; `categories`: each member's own category (absent: none of their own). */
export type SeedTransactionInput = {
  date: string;
  payee: string;
  /** Minor units. */
  amount: number;
  type?: StoredBudgetTransaction["type"];
  categories?: Record<string, string>;
};

/**
 * Seeds transactions into an account, one month document per month (replacing what the month held), as `addBudgetTransaction`
 * stores them: each member with a category given gets their own confirmed entry. Resolves with the ids, in input order.
 */
export const seedTransactions = async (account: SeededAccount, inputs: SeedTransactionInput[]): Promise<string[]> => {
  const transactions = inputs.map(
    ({ date, payee, amount, type = "expense", categories = {} }): StoredBudgetTransaction => ({
      id: crypto.randomUUID(),
      date,
      type,
      amount,
      currency: MAIN_CURRENCY,
      amountMain: amount,
      rate: 1,
      rateDate: date,
      rateOverridden: false,
      payee,
      description: "",
      members: Object.fromEntries(
        Object.entries(categories).map(([uid, categoryId]) => [uid, { categoryId, confirmed: true, excluded: false }]),
      ),
    }),
  );
  const months = new Map<string, StoredBudgetTransaction[]>();
  transactions.forEach((transaction) => {
    const month = transaction.date.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), transaction]);
  });
  await Promise.all(
    [...months].map(async ([month, monthTransactions]) => {
      const payload: BudgetMonthPayload = { transactions: monthTransactions };
      const path = monthPath(account.id, month);
      const monthDoc: Seed<BudgetMonthDoc> = {
        accountId: account.id,
        memberIds: account.memberIds,
        month,
        payload: await encryptJson(payload, account.key, path),
      };
      await seedDocument(path, monthDoc);
    }),
  );
  return transactions.map(({ id }) => id);
};

/** Seeds the plan of `month` ("yyyy-MM") with these limits (expense category id → minor units). */
export const seedPlan = async ({ user, userKey }: SeededBudget, month: string, limits: Record<string, number>): Promise<void> => {
  const path = `budget_plans/${user.uid}_${month}`;
  const payload: BudgetPlanPayload = { limits, plannedIncome: {} };
  const plan: Seed<BudgetPlanDoc> = {
    ownerId: user.uid,
    month,
    payload: await encryptJson(payload, userKey, path),
    updatedAt: Date.now(),
  };
  await seedDocument(path, plan);
};

export type SeedRecurringInput = { payee: string; amount: number; dueDate: string; categories: Record<string, string> };

/**
 * Seeds monthly recurring expenses of an account (replacing what it held), first due on `dueDate` and not paid yet;
 * `categories`: each member's own category.
 */
export const seedRecurring = async (account: SeededAccount, inputs: SeedRecurringInput[]): Promise<void> => {
  const path = recurringPath(account.id);
  const recurring = inputs.map(
    ({ payee, amount, dueDate, categories }): StoredBudgetRecurring => ({
      id: crypto.randomUUID(),
      type: "expense",
      payee,
      amount,
      currency: MAIN_CURRENCY,
      amountMain: amount,
      rule: { pattern: { frequency: "monthly", interval: 1, day: Number(dueDate.slice(8)) }, start: dueDate, end: { type: "never" } },
      createdAt: Date.now(),
      members: Object.fromEntries(Object.entries(categories).map(([uid, categoryId]) => [uid, { categoryId, occurrences: {} }])),
    }),
  );
  const payload: BudgetRecurringPayload = { recurring };
  const recurringDoc: Seed<BudgetRecurringDoc> = {
    accountId: account.id,
    memberIds: account.memberIds,
    payload: await encryptJson(payload, account.key, path),
  };
  await seedDocument(path, recurringDoc);
};

/** Opens a stored payload (read back as base64) with the account key. */
const openPayload = <T>(payload: string, account: SeededAccount, path: string) =>
  decryptJson<T>(Buffer.from(payload, "base64"), account.key, path);

/** The transactions of an account's month as stored (per-member entries in `members`); empty when the month has none. */
export const readTransactions = async (account: SeededAccount, month: string): Promise<StoredBudgetTransaction[]> => {
  const path = monthPath(account.id, month);
  const stored = await readDocument(path);
  if (typeof stored?.payload !== "string") return [];
  return (await openPayload<BudgetMonthPayload>(stored.payload, account, path)).transactions;
};

/** The recurring transactions of an account as stored (per-member entries in `members`). */
export const readRecurring = async (account: SeededAccount): Promise<StoredBudgetRecurring[]> => {
  const path = recurringPath(account.id);
  const stored = await readDocument(path);
  if (typeof stored?.payload !== "string") return [];
  return (await openPayload<BudgetRecurringPayload>(stored.payload, account, path)).recurring;
};

/** Key pins as `inviteToBudgetAccount` stores them after a first share with each of `friends` (their keys as seeded). */
export const pinPublicKeys = async (friends: SeededBudget[]): Promise<Record<string, string>> =>
  Object.fromEntries(
    await Promise.all(
      friends.map(async ({ user, publicKey }): Promise<[string, string]> => [user.uid, await publicKeyFingerprint(publicKey)]),
    ),
  );

/** The Safety code `viewer` sees with `other`, as the app shows it (the digits, without the group spacing). */
export const expectedSafetyCode = async (viewer: SeededBudget, other: SeededBudget): Promise<string> =>
  (await safetyCode(viewer.publicKey, other.publicKey)).join("");

/**
 * Signs `budget`'s user in in a new browser context and unlocks their Budget on Budget Settings. The device is
 * remembered, so `page.goto` / `page.reload()` keep the budget open.
 */
export const openBudgetAs = async (browser: Browser, { user }: SeededBudget, passphrase: string): Promise<Page> => {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, user);
  await page.goto("/planning/budget/settings");
  await new BudgetGatePage(page).unlock(passphrase);
  await expect(new BudgetSettingsPage(page).lockButton).toBeVisible();
  return page;
};

/** Polls `recipient`'s notifications for a Budget one of `type` from `sender` about the account `accountId`. */
export const expectBudgetNotification = (
  recipient: E2EUser,
  type: AppNotification["type"],
  sender: E2EUser,
  accountId: string,
) =>
  expect
    .poll(() => readNotifications(recipient))
    .toContainEqual(
      expect.objectContaining({ type, senderUid: sender.uid, budgetAccountId: accountId } satisfies Partial<AppNotification>),
    );
