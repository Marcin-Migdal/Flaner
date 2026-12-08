import i18next from "i18next";
import type {
  BudgetAccountDoc,
  BudgetAccountPayload,
  BudgetCategoriesDoc,
  BudgetKeysDoc,
  BudgetProfileDoc,
  BudgetProfilePayload,
  BudgetPublicKeyDoc,
} from "../../../packages/planning/src/api/budget/types";
import planningEn from "../../../packages/planning/public/locales/en/planning.json";
import {
  KDF_ITERATIONS,
  derivePassphraseKey,
  deriveRecoveryKey,
  encryptJson,
  exportPublicKey,
  generateDataKey,
  generateKeyPair,
  generateRecoveryKey,
  generateSalt,
  wrapDataKey,
  wrapPrivateKey,
} from "../../../packages/planning/src/utils/budgetCrypto";
import { buildDefaultCategoryTree } from "../../../packages/planning/src/utils/defaultBudgetCategories";
import { seedDocument, uniqueId, type E2EUser, type Seed } from "./emulator";

export type SeedBudgetOptions = { passphrase: string; accountName: string };

// The browser locale of every Playwright project (en-US): what the onboarding wizard picks by default
const MAIN_CURRENCY = "USD";

/**
 * Seeds an onboarded Budget for `user`, as `createBudget` writes it after the wizard (English default categories, one
 * main account in USD). Resolves with the recovery key (display form). The budget opens locked: unlock it in the UI,
 * with `remember: false` to leave the device unremembered as the wizard does.
 */
export const seedBudget = async (user: E2EUser, { passphrase, accountName }: SeedBudgetOptions): Promise<string> => {
  const { uid } = user;
  const recoveryKey = generateRecoveryKey();
  const accountId = uniqueId("acc");
  const keysPath = `budget_keys/${uid}`;
  const profilePath = `budget_profiles/${uid}`;
  const categoriesPath = `budget_categories/${uid}`;
  const accountPath = `budget_accounts/${accountId}`;
  const now = Date.now();

  const salt = generateSalt();
  const userKey = await generateDataKey();
  const accountKey = await generateDataKey();
  const keyPair = await generateKeyPair();
  const i18n = i18next.createInstance();
  await i18n.init({ lng: "en", ns: ["planning"], defaultNS: "planning", resources: { en: { planning: planningEn } } });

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
  const publicKey: Seed<BudgetPublicKeyDoc> = { publicKey: await exportPublicKey(keyPair.publicKey), createdAt: now };
  const profilePayload: BudgetProfilePayload = { fileAccountMappings: {} };
  const profile: Seed<BudgetProfileDoc> = {
    mainCurrency: MAIN_CURRENCY,
    mainAccountId: accountId,
    payload: await encryptJson(profilePayload, userKey, profilePath),
    createdAt: now,
    updatedAt: now,
  };
  const categories: Seed<BudgetCategoriesDoc> = {
    payload: await encryptJson(buildDefaultCategoryTree(i18n.t), userKey, categoriesPath),
    updatedAt: now,
  };
  const accountPayload: BudgetAccountPayload = { name: accountName };
  const account: Seed<BudgetAccountDoc> = {
    memberIds: [uid],
    ownerId: uid,
    defaultCurrency: MAIN_CURRENCY,
    wrappedKeys: { [uid]: await wrapDataKey(accountKey, userKey, accountPath) },
    payload: await encryptJson(accountPayload, accountKey, accountPath),
    createdAt: now,
  };

  await Promise.all([
    seedDocument(keysPath, keys),
    seedDocument(`budget_public_keys/${uid}`, publicKey),
    seedDocument(profilePath, profile),
    seedDocument(categoriesPath, categories),
    seedDocument(accountPath, account),
  ]);
  return recoveryKey;
};
