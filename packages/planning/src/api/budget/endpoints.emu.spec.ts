// Runs against the Firestore + Auth emulators with the real security rules: `npm run test:emulator`.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fb } from "@flaner/shared/firebase";
import { setupEmulator } from "@flaner/test-utils/emulator";
import { addMonths, format, setDate } from "date-fns";
import { Bytes, collection, deleteDoc, doc, setDoc } from "firebase/firestore";
import {
  decryptJson,
  encryptJson,
  exportPublicKey,
  generateDataKey,
  generateKeyPair,
  generateRecoveryKey,
  importPublicKey,
  nonExtractableCopy,
  publicKeyFingerprint,
  unwrapDataKey,
  unwrapFromSender,
  wrapDataKey,
} from "../../utils/budgetCrypto";
import { ruleId } from "../../utils/categorizationRules";
import { addCategory, addSubcategory, reorderCategories } from "../../utils/categoryTree";
import { monthOfDate } from "../../utils/monthLedger";
import { countedAmountMain, splitRest } from "../../utils/splitOffs";
import {
  buildImportPreview,
  decodeStatementFile,
  findImportTemplate,
  parseStatementRows,
  parseTemplateRows,
  readStatement,
  splitRowsByFileAccount,
  importTemplateKey,
} from "../../utils/statementImport";
import {
  MAX_MONTH_PAYLOAD_BYTES,
  acceptBudgetInvitation,
  addBudgetAccount,
  addBudgetSplitOff,
  addBudgetTransaction,
  cancelBudgetInvitation,
  getReceivedBudgetInvitations,
  subscribeToReceivedBudgetInvitations,
  changeBudgetPassphrase,
  countBudgetAccountTransactions,
  countBudgetCategoryTransactions,
  createBudget,
  PUBLIC_KEY_CHANGED_ERROR,
  deleteBudgetAccount,
  deleteBudgetCategory,
  deleteBudgetRule,
  deleteBudgetRecurring,
  deleteBudgetTransaction,
  deleteBudgetTransactions,
  dismissBudgetPlanRecurring,
  editBudgetRule,
  getBudgetAccountMembers,
  getBudgetSafetyCode,
  getBudgetAccounts,
  getBudgetAccountsWithTransactions,
  getBudgetInviteCandidates,
  getBudgetInvitations,
  getBudgetCategories,
  getBudgetPlan,
  getBudgetProfile,
  getBudgetRules,
  restoreBudgetCategoriesAndRules,
  getBudgetRecurring,
  addBudgetRecurringFromSuggestion,
  dismissBudgetRecurringSuggestion,
  getAccountTransactions,
  getBudgetTransactions,
  getLastBudgetPlanBefore,
  getLockedBudget,
  importBudgetTransactions,
  inviteToBudgetAccount,
  leaveBudgetAccount,
  linkBudgetRecurringOccurrence,
  linkBudgetRefund,
  removeBudgetSplitOff,
  makeBudgetTransactionRecurring,
  openBudget,
  rejectBudgetInvitation,
  rememberFileAccountMappings,
  replaceRecoveryKey,
  saveImportTemplate,
  resetBudget,
  countSharedBudgetAccounts,
  setBudgetPlanAmount,
  setBudgetMainCurrency,
  removeBudgetAccountMember,
  setMainBudgetAccount,
  startBudgetPlan,
  setBudgetRecurringExcluded,
  stopBudgetRecurring,
  syncSharedRecurring,
  transferBudgetAccountOwnership,
  unlinkBudgetRecurringOccurrence,
  unlinkBudgetRefund,
  unlockWithPassphrase,
  unlockWithRecoveryKey,
  updateBudgetAccount,
  updateBudgetCategories,
  updateBudgetRecurringRule,
  updateBudgetSplitOff,
  updateBudgetTransactions,
} from "./endpoints";
import type {
  ImportTemplate,
  BudgetAccountDoc,
  BudgetInvitationPayload,
  BudgetMonthPayload,
  BudgetRecurringPayload,
  BudgetCategoryTree,
  BudgetRule,
  BudgetTransaction,
  BudgetTransactionInput,
  BudgetTransactionPatch,
  BudgetTransactionRef,
  CreateBudgetInput,
  RepeatRuleInput,
  UnlockedBudget,
} from "./types";

const { signInAs, read, list, seed } = setupEmulator();

const ME = "budget-user";
const OTHER = "budget-intruder";
const DENIED = { code: "permission-denied" };

// A transaction in the account's month of `date` (no exchange rate involved)
const monthTransaction = (accountId: string, date = "2026-11-14"): BudgetTransactionInput => ({
  accountId,
  date,
  type: "expense",
  amount: 1000,
  currency: "PLN",
  amountMain: 1000,
  rate: 1,
  rateDate: date,
  rateOverridden: false,
  payee: "Shop",
  description: "",
  categoryId: null,
  confirmed: false,
  excluded: false,
});

const categories: BudgetCategoryTree = {
  expense: [
    {
      id: "cat-food",
      name: "Shopping",
      icon: "shopping-bag",
      color: 8,
      subcategories: [{ id: "sub-groceries", name: "Groceries" }],
    },
  ],
  income: [{ id: "cat-salary", name: "Salary", icon: "wallet", color: 3, subcategories: [] }],
};

const input = (overrides: Partial<CreateBudgetInput> = {}): CreateBudgetInput => ({
  passphrase: "purple tractor sings loudly",
  recoveryKey: generateRecoveryKey(),
  mainCurrency: "PLN",
  mainAccount: { name: "Secret Bank Account", currency: "EUR" },
  categories,
  ...overrides,
});

// The private key belongs to the public key stored in `budget_public_keys/{uid}`: both sides derive the same secret
const expectKeyPairOf = async (uid: string, privateKey: CryptoKey | undefined) => {
  if (!privateKey) throw new Error("private key missing");
  const stored = await read(`budget_public_keys/${uid}`);
  if (!(stored?.publicKey instanceof Bytes)) throw new Error("public key missing");
  const peer = await generateKeyPair();
  const secret = (own: CryptoKey, other: CryptoKey) => crypto.subtle.deriveBits({ name: "ECDH", public: other }, own, 256);

  expect(stored.publicKey.toUint8Array()).toHaveLength(65);
  expect(await secret(privateKey, peer.publicKey)).toEqual(
    await secret(peer.privateKey, await importPublicKey(stored.publicKey.toUint8Array())),
  );
};

const lockedBudget = async (uid: string) => {
  const locked = await getLockedBudget(uid);
  if (!locked) throw new Error("keys missing");
  return locked;
};

// Turns the user's keys back into keys written before #278: no wrappedPrivateKey, no public key
const dropKeyPair = async (uid: string) => {
  const { wrappedPrivateKey: _dropped, ...keys } = (await read(`budget_keys/${uid}`)) ?? {};
  await seed({ [`budget_keys/${uid}`]: keys });
  await deleteDoc(doc(fb.firestore, `budget_public_keys/${uid}`));
};

describe("budget endpoints", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("onboarding creates keys, profile, categories and the main account", async () => {
    await signInAs(ME);
    expect(await getLockedBudget(ME)).toBeNull();

    const budget = await createBudget(ME, input());

    const accounts = await getBudgetAccounts(budget);
    expect(accounts).toEqual([
      expect.objectContaining({ name: "Secret Bank Account", defaultCurrency: "EUR", hidden: false }),
    ]);
    expect(await getBudgetProfile(budget)).toEqual({
      mainCurrency: "PLN",
      mainAccountId: accounts[0].id,
      fileAccountMappings: {},
    });
    expect(await getBudgetCategories(budget)).toEqual(categories);
    expect(await getLockedBudget(ME)).toEqual(budget.locked);
  });

  it("onboarding creates the key pair: the private key wrapped in the keys, the public key published", async () => {
    await signInAs(ME);

    const budget = await createBudget(ME, input());

    expect(budget.locked.wrappedPrivateKey).toBeInstanceOf(Uint8Array);
    await expectKeyPairOf(ME, budget.privateKey);
    await expect(crypto.subtle.exportKey("pkcs8", budget.privateKey ?? budget.userKey)).rejects.toThrow();
  });

  it("the private key is available after unlocking with the passphrase, the recovery key and a remembered key", async () => {
    await signInAs(ME);
    const recoveryKey = generateRecoveryKey();
    const budget = await createBudget(ME, input({ recoveryKey }));
    const locked = await lockedBudget(ME);

    await expectKeyPairOf(ME, (await unlockWithPassphrase(locked, "purple tractor sings loudly")).privateKey);
    await expectKeyPairOf(ME, (await unlockWithRecoveryKey(locked, recoveryKey)).privateKey);
    const remembered = { uid: ME, keyId: budget.keyId, userKey: await nonExtractableCopy(budget.userKey) };
    await expectKeyPairOf(ME, (await openBudget(locked, remembered)).privateKey);
  });

  it("the first unlock of keys written before #278 creates the key pair once, in one transaction", async () => {
    await signInAs(ME);
    await createBudget(ME, input());
    await dropKeyPair(ME);
    const before = await read(`budget_keys/${ME}`);

    const unlocked = await unlockWithPassphrase(await lockedBudget(ME), "purple tractor sings loudly");

    await expectKeyPairOf(ME, unlocked.privateKey);
    const after = await read(`budget_keys/${ME}`);
    expect(after).toEqual({ ...before, wrappedPrivateKey: expect.any(Bytes), updatedAt: expect.any(Number) });
    const stalePublicKey = await read(`budget_public_keys/${ME}`);

    // A stale copy of the old keys (another tab) unwraps the stored pair instead of making a second one
    const stale = { ...(await lockedBudget(ME)), wrappedPrivateKey: undefined };
    await expectKeyPairOf(ME, (await unlockWithPassphrase(stale, "purple tractor sings loudly")).privateKey);
    expect(await read(`budget_keys/${ME}`)).toEqual(after);
    expect(await read(`budget_public_keys/${ME}`)).toEqual(stalePublicKey);
  });

  it("a key pair that cannot be created opens the budget without a private key and is retried at the next unlock", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    await signInAs(ME);
    const budget = await createBudget(ME, input());
    await dropKeyPair(ME);
    const locked = await lockedBudget(ME);
    const remembered = { uid: ME, keyId: budget.keyId, userKey: await nonExtractableCopy(budget.userKey) };

    // Fails like a lost connection would: the transaction cannot read the keys
    await signInAs(OTHER);
    const failed = await openBudget(locked, remembered);
    expect(failed.privateKey).toBeUndefined();
    expect(reportError).toHaveBeenCalledOnce();
    await signInAs(ME);
    expect((await read(`budget_keys/${ME}`))?.wrappedPrivateKey).toBeUndefined();
    expect(await read(`budget_public_keys/${ME}`)).toBeUndefined();

    await expectKeyPairOf(ME, (await openBudget(locked, remembered)).privateKey);
  });

  it("stores no readable account name, category name or passphrase", async () => {
    await signInAs(ME);
    const passphrase = "purple tractor sings loudly";
    await createBudget(ME, input({ passphrase }));

    const stored = JSON.stringify([
      await read(`budget_keys/${ME}`),
      await read(`budget_profiles/${ME}`),
      await read(`budget_categories/${ME}`),
      await list("budget_accounts"),
    ]);
    expect(stored).not.toContain("Secret Bank Account");
    expect(stored).not.toContain("Groceries");
    expect(stored).not.toContain(passphrase);
  });

  it("unlocks with the passphrase and rejects a wrong one", async () => {
    await signInAs(ME);
    await createBudget(ME, input());
    const locked = await getLockedBudget(ME);
    if (!locked) throw new Error("keys missing");

    const unlocked = await unlockWithPassphrase(locked, "purple tractor sings loudly");
    expect(await getBudgetAccounts(unlocked)).toHaveLength(1);

    await expect(unlockWithPassphrase(locked, "orange tractor sings loudly")).rejects.toThrow(
      "planning:errors.budget.wrongPassphrase",
    );
  });

  it("unlocks with the recovery key in any formatting and rejects another key", async () => {
    await signInAs(ME);
    const recoveryKey = generateRecoveryKey();
    await createBudget(ME, input({ recoveryKey }));
    const locked = await getLockedBudget(ME);
    if (!locked) throw new Error("keys missing");

    const unlocked = await unlockWithRecoveryKey(locked, recoveryKey.replace(/-/g, "").toLowerCase());
    expect(await getBudgetAccounts(unlocked)).toHaveLength(1);

    await expect(unlockWithRecoveryKey(locked, generateRecoveryKey())).rejects.toThrow(
      "planning:errors.budget.wrongRecoveryKey",
    );
    await expect(unlockWithRecoveryKey(locked, "not a key")).rejects.toThrow(
      "planning:errors.budget.invalidRecoveryKey",
    );
  });

  it("changes the passphrase with the old passphrase or the recovery key, without re-encrypting data", async () => {
    await signInAs(ME);
    const recoveryKey = generateRecoveryKey();
    await createBudget(ME, input({ recoveryKey }));
    const before = [
      await read(`budget_profiles/${ME}`),
      await read(`budget_categories/${ME}`),
      await list("budget_accounts"),
      (await read(`budget_keys/${ME}`))?.wrappedPrivateKey,
      await read(`budget_public_keys/${ME}`),
    ];
    const locked = async () => {
      const keys = await getLockedBudget(ME);
      if (!keys) throw new Error("keys missing");
      return keys;
    };

    await changeBudgetPassphrase(await unlockWithPassphrase(await locked(), "purple tractor sings loudly"), "green kettle hums softly");
    await expect(unlockWithPassphrase(await locked(), "purple tractor sings loudly")).rejects.toThrow(
      "planning:errors.budget.wrongPassphrase",
    );
    const unlocked = await unlockWithPassphrase(await locked(), "green kettle hums softly");
    expect(unlocked.keyId).toBe((await locked()).keyId);

    await changeBudgetPassphrase(await unlockWithRecoveryKey(await locked(), recoveryKey), "blue piano naps daily");
    expect(await getBudgetAccounts(await unlockWithPassphrase(await locked(), "blue piano naps daily"))).toHaveLength(1);
    expect([
      await read(`budget_profiles/${ME}`),
      await read(`budget_categories/${ME}`),
      await list("budget_accounts"),
      (await read(`budget_keys/${ME}`))?.wrappedPrivateKey,
      await read(`budget_public_keys/${ME}`),
    ]).toEqual(before);
  });

  it("a new recovery key unlocks and the old one stops working", async () => {
    await signInAs(ME);
    const oldKey = generateRecoveryKey();
    const budget = await createBudget(ME, input({ recoveryKey: oldKey }));
    const newKey = generateRecoveryKey();
    const keyPair = [(await read(`budget_keys/${ME}`))?.wrappedPrivateKey, await read(`budget_public_keys/${ME}`)];

    await replaceRecoveryKey(budget, newKey);

    expect([(await read(`budget_keys/${ME}`))?.wrappedPrivateKey, await read(`budget_public_keys/${ME}`)]).toEqual(keyPair);
    const locked = await getLockedBudget(ME);
    if (!locked) throw new Error("keys missing");
    await expect(unlockWithRecoveryKey(locked, oldKey)).rejects.toThrow("planning:errors.budget.wrongRecoveryKey");
    expect(await getBudgetAccounts(await unlockWithRecoveryKey(locked, newKey))).toHaveLength(1);
    expect(await getBudgetAccounts(await unlockWithPassphrase(locked, "purple tractor sings loudly"))).toHaveLength(1);
  });

  it("reset deletes every budget document of the user and allows a new onboarding", async () => {
    await signInAs(OTHER);
    const otherBudget = await createBudget(OTHER, input());
    const [otherAccount] = await getBudgetAccounts(otherBudget);
    await addBudgetTransaction(otherBudget, monthTransaction(otherAccount.id));
    await setBudgetPlanAmount(otherBudget, { month: "2026-11", type: "expense", categoryId: "cat-food", amount: 100 });
    await signInAs(ME);
    const budget = await createBudget(ME, input());
    const [account] = await getBudgetAccounts(budget);
    await addBudgetTransaction(budget, monthTransaction(account.id, "2026-10-02"));
    await addBudgetTransaction(budget, monthTransaction(account.id, "2026-11-02"));
    await setBudgetPlanAmount(budget, { month: "2026-10", type: "expense", categoryId: "cat-food", amount: 100 });
    await setBudgetPlanAmount(budget, { month: "2026-11", type: "income", categoryId: "cat-salary", amount: 100 });
    await addBudgetTransaction(budget, { ...monthTransaction(account.id), categoryId: "cat-food", confirmed: true });
    expect(await read(`budget_rules/${ME}`)).toBeDefined();

    await resetBudget(ME);

    const plans = Object.values(await list("budget_plans"));
    expect(plans.map((plan) => plan.ownerId)).toEqual([OTHER]);

    const months = Object.values(await list("budget_months"));
    expect(months.map((month) => month.memberIds)).toEqual([[OTHER]]);

    expect(await read(`budget_keys/${ME}`)).toBeUndefined();
    expect(await read(`budget_public_keys/${ME}`)).toBeUndefined();
    expect(await read(`budget_profiles/${ME}`)).toBeUndefined();
    expect(await read(`budget_categories/${ME}`)).toBeUndefined();
    expect(await read(`budget_rules/${ME}`)).toBeUndefined();
    const accounts = Object.values(await list("budget_accounts"));
    expect(accounts.map((account) => account.memberIds)).toEqual([[OTHER]]);
    expect(await read(`budget_keys/${OTHER}`)).toBeDefined();

    await createBudget(ME, input());
    expect(await getLockedBudget(ME)).not.toBeNull();
  });

  it("refuses to re-wrap a budget that was reset in the meantime", async () => {
    await signInAs(ME);
    const stale = await createBudget(ME, input());
    await resetBudget(ME);
    await createBudget(ME, input());

    await expect(changeBudgetPassphrase(stale, "green kettle hums softly")).rejects.toThrow(
      "planning:errors.budget.keyChanged",
    );
    await expect(replaceRecoveryKey(stale, generateRecoveryKey())).rejects.toThrow("planning:errors.budget.keyChanged");
  });

  it("never runs onboarding twice", async () => {
    await signInAs(ME);
    await createBudget(ME, input());

    await expect(createBudget(ME, input())).rejects.toThrow("planning:errors.budget.alreadySetUp");
    expect(Object.keys(await list("budget_accounts"))).toHaveLength(1);
  });

  it("denies another user", async () => {
    await signInAs(ME);
    const budget = await createBudget(ME, input());

    await signInAs(OTHER);
    await expect(getLockedBudget(ME)).rejects.toMatchObject(DENIED);
    await expect(getBudgetProfile(budget)).rejects.toMatchObject(DENIED);
    await expect(getBudgetCategories(budget)).rejects.toMatchObject(DENIED);
    await expect(getBudgetAccounts(budget)).rejects.toMatchObject(DENIED);
    await expect(createBudget(ME, input())).rejects.toMatchObject(DENIED);
    await expect(changeBudgetPassphrase(budget, "green kettle hums softly")).rejects.toMatchObject(DENIED);
    await expect(resetBudget(ME)).rejects.toMatchObject(DENIED);
    expect(await getBudgetAccounts({ ...budget, uid: OTHER })).toEqual([]);
  });
});

// One edit through the bulk endpoint
const updateOne = async (budget: UnlockedBudget, ref: BudgetTransactionRef, patch: BudgetTransactionPatch) => {
  const [updated] = await updateBudgetTransactions(budget, [{ ref, patch }]);
  return updated;
};

describe("budget transactions", () => {
  const transaction = (accountId: string, overrides: Partial<BudgetTransactionInput> = {}): BudgetTransactionInput => ({
    accountId,
    date: "2026-11-14",
    type: "expense",
    amount: 2550,
    currency: "EUR",
    // The exchange rate is looked up by the form, so no external call happens here
    amountMain: 10965,
    rate: 4.3,
    rateDate: "2026-11-13",
    rateOverridden: false,
    payee: "Secret Payee",
    description: "Secret note",
    categoryId: "sub-groceries",
    confirmed: true,
    excluded: false,
    ...overrides,
  });

  const setUp = async (): Promise<{ budget: UnlockedBudget; accountId: string }> => {
    await signInAs(ME);
    const budget = await createBudget(ME, input());
    const [account] = await getBudgetAccounts(budget);
    return { budget, accountId: account.id };
  };

  it("round-trips transactions encrypted: nothing readable about payee, note or amount is stored", async () => {
    const { budget, accountId } = await setUp();

    const added = await addBudgetTransaction(budget, transaction(accountId));

    expect(await getBudgetTransactions(budget, { from: "2026-11", to: "2026-11" })).toEqual([added]);
    const stored = await read(`budget_months/${accountId}_2026-11`);
    expect(stored).toEqual({ accountId, memberIds: [ME], month: "2026-11", payload: expect.anything() });
    const raw = JSON.stringify(stored);
    for (const secret of ["Secret Payee", "Secret note", "2550", "10965", "sub-groceries"]) {
      expect(raw).not.toContain(secret);
    }
  });

  it("packs transactions into one document per account and month, and queries a month range", async () => {
    const { budget, accountId } = await setUp();

    const october = await addBudgetTransaction(budget, transaction(accountId, { date: "2026-10-31" }));
    const first = await addBudgetTransaction(budget, transaction(accountId, { date: "2026-11-01" }));
    const second = await addBudgetTransaction(budget, transaction(accountId, { date: "2026-11-30", type: "income" }));
    const december = await addBudgetTransaction(budget, transaction(accountId, { date: "2026-12-01" }));

    expect(Object.keys(await list("budget_months")).sort()).toEqual([
      `${accountId}_2026-10`,
      `${accountId}_2026-11`,
      `${accountId}_2026-12`,
    ]);
    expect(await getBudgetTransactions(budget, { from: "2026-11", to: "2026-11" })).toEqual([first, second]);
    expect(await getBudgetTransactions(budget, { from: "2026-10", to: "2026-12" })).toEqual(
      expect.arrayContaining([october, first, second, december]),
    );
  });

  it("deletes a transaction and the month document with its last one", async () => {
    const { budget, accountId } = await setUp();
    const first = await addBudgetTransaction(budget, transaction(accountId));
    const second = await addBudgetTransaction(budget, transaction(accountId, { payee: "Other" }));

    await deleteBudgetTransaction(budget, first);
    expect(await getBudgetTransactions(budget, { from: "2026-11", to: "2026-11" })).toEqual([second]);

    await deleteBudgetTransaction(budget, second);
    expect(await read(`budget_months/${accountId}_2026-11`)).toBeUndefined();
  });

  it("rejects a write that would push the month over the size guard, keeping the month as it was", async () => {
    const { budget, accountId } = await setUp();
    const kept = await addBudgetTransaction(budget, transaction(accountId));

    await expect(
      addBudgetTransaction(budget, transaction(accountId, { description: "x".repeat(MAX_MONTH_PAYLOAD_BYTES) })),
    ).rejects.toThrow("planning:errors.budget.monthTooLarge");
    expect(await getBudgetTransactions(budget, { from: "2026-11", to: "2026-11" })).toEqual([kept]);
  });

  // Accounts beyond the main one are created in Settings (#177); written here directly, as that flow would
  const addAccount = async (budget: UnlockedBudget, name: string): Promise<string> => {
    const ref = doc(collection(fb.firestore, "budget_accounts"));
    const accountKey = await generateDataKey();
    const path = `budget_accounts/${ref.id}`;
    const accountDoc: BudgetAccountDoc = {
      memberIds: [budget.uid],
      ownerId: budget.uid,
      defaultCurrency: "PLN",
      wrappedKeys: { [budget.uid]: Bytes.fromUint8Array(await wrapDataKey(accountKey, budget.userKey, path)) },
      payload: Bytes.fromUint8Array(await encryptJson({ name }, accountKey, path)),
      createdAt: Date.now(),
    };
    await setDoc(ref, accountDoc);
    return ref.id;
  };

  it("edits a transaction in place, keeping its position in the month", async () => {
    const { budget, accountId } = await setUp();
    const first = await addBudgetTransaction(budget, transaction(accountId));
    const second = await addBudgetTransaction(budget, transaction(accountId, { payee: "Second" }));

    const edited = await updateOne(budget, first, { payee: "Renamed", amount: 3000, confirmed: false });

    expect(edited).toEqual({ ...first, payee: "Renamed", amount: 3000, confirmed: false });
    expect(await getBudgetTransactions(budget, { from: "2026-11", to: "2026-11" })).toEqual([edited, second]);
  });

  it("moves a transaction to another month atomically, deleting the month it leaves empty", async () => {
    const { budget, accountId } = await setUp();
    const moved = await addBudgetTransaction(budget, transaction(accountId, { date: "2026-11-14" }));

    const edited = await updateOne(budget, moved, { date: "2026-12-02" });

    expect(edited).toEqual({ ...moved, date: "2026-12-02" });
    expect(Object.keys(await list("budget_months"))).toEqual([`${accountId}_2026-12`]);
    expect(await getBudgetTransactions(budget, { from: "2026-11", to: "2026-12" })).toEqual([edited]);
  });

  it("moves a transaction to another account and month in one write, leaving the other rows where they were", async () => {
    const { budget, accountId } = await setUp();
    const savingsId = await addAccount(budget, "Savings");
    const moved = await addBudgetTransaction(budget, transaction(accountId));
    const stays = await addBudgetTransaction(budget, transaction(accountId, { payee: "Stays" }));
    const there = await addBudgetTransaction(budget, transaction(savingsId, { date: "2026-10-03", payee: "There" }));

    const edited = await updateOne(budget, moved, { accountId: savingsId, date: "2026-10-20" });

    expect(edited).toEqual({ ...moved, accountId: savingsId, date: "2026-10-20" });
    expect(await getBudgetTransactions(budget, { from: "2026-11", to: "2026-11" })).toEqual([stays]);
    expect(await getBudgetTransactions(budget, { from: "2026-10", to: "2026-10" })).toEqual([there, edited]);
  });

  it("never changes the frozen import fields of an imported transaction", async () => {
    const { budget, accountId } = await setUp();
    const imported = await addBudgetTransaction(
      budget,
      transaction(accountId, { sourceFile: "statement.csv", importHash: "frozen-hash", counterpartyAccount: "12345678" }),
    );
    // Not a fresh literal, so the extra fields get past the type, as a careless caller's object would
    const patch: BudgetTransactionPatch = Object.assign(
      { payee: "Fixed" },
      { importHash: "x", sourceFile: "y", counterpartyAccount: "z" },
    );

    const edited = await updateOne(budget, imported, patch);

    expect(edited).toMatchObject({
      payee: "Fixed",
      sourceFile: "statement.csv",
      importHash: "frozen-hash",
      counterpartyAccount: "12345678",
    });
    expect(await getBudgetTransactions(budget, { from: "2026-11", to: "2026-11" })).toEqual([edited]);

    // A bulk category change that also moves the row keeps them too
    const [moved] = await updateBudgetTransactions(budget, [
      { ref: edited, patch: { date: "2026-12-01", categoryId: "cat-food", confirmed: true } },
    ]);
    expect(moved).toMatchObject({ sourceFile: "statement.csv", importHash: "frozen-hash", counterpartyAccount: "12345678" });
    expect(await getBudgetTransactions(budget, { from: "2026-12", to: "2026-12" })).toEqual([moved]);
  });

  it("applies bulk edits and bulk deletes across months and accounts in one transaction", async () => {
    const { budget, accountId } = await setUp();
    const savingsId = await addAccount(budget, "Savings");
    const a = await addBudgetTransaction(budget, transaction(accountId, { categoryId: null, confirmed: false }));
    const b = await addBudgetTransaction(budget, transaction(savingsId, { date: "2026-10-01", confirmed: false }));
    const c = await addBudgetTransaction(budget, transaction(savingsId, { date: "2026-10-02" }));

    const edited = await updateBudgetTransactions(budget, [
      { ref: a, patch: { categoryId: "cat-food", confirmed: true } },
      { ref: b, patch: { categoryId: "cat-food", confirmed: true } },
    ]);
    expect(edited).toEqual([
      { ...a, categoryId: "cat-food", confirmed: true },
      { ...b, categoryId: "cat-food", confirmed: true },
    ]);

    await deleteBudgetTransactions(budget, [edited[0], edited[1]]);
    expect(await getBudgetTransactions(budget, { from: "2026-10", to: "2026-11" })).toEqual([c]);
    expect(Object.keys(await list("budget_months"))).toEqual([`${savingsId}_2026-10`]);
  });

  it("fails as a whole when one edited transaction no longer exists", async () => {
    const { budget, accountId } = await setUp();
    const kept = await addBudgetTransaction(budget, transaction(accountId));

    await expect(
      updateBudgetTransactions(budget, [
        { ref: kept, patch: { payee: "Changed" } },
        { ref: { ...kept, id: "gone" }, patch: { payee: "Changed" } },
      ]),
    ).rejects.toThrow("planning:errors.budget.transactionMissing");
    expect(await getBudgetTransactions(budget, { from: "2026-11", to: "2026-11" })).toEqual([kept]);
  });

  it("imports many transactions into their months at once, keeping the import fields", async () => {
    const { budget, accountId } = await setUp();
    const kept = await addBudgetTransaction(budget, transaction(accountId));
    const imported = { importHash: "hash-1", sourceFile: "statement.csv", counterpartyAccount: "123" };

    const added = await importBudgetTransactions(budget, [
      transaction(accountId, { date: "2026-10-02", ...imported }),
      transaction(accountId, { date: "2026-11-20", payee: "Second" }),
    ]);

    expect(added).toHaveLength(2);
    expect(new Set(added.map(({ id }) => id)).size).toBe(2);
    expect(await getBudgetTransactions(budget, { from: "2026-10", to: "2026-11" })).toEqual(
      expect.arrayContaining([kept, ...added]),
    );
    expect(added[0]).toMatchObject(imported);
    // One account's months, read document by document across a year boundary and gaps
    expect(await getAccountTransactions(budget, accountId, { from: "2025-12", to: "2026-11" })).toEqual(
      expect.arrayContaining([kept, ...added]),
    );
    expect(await getAccountTransactions(budget, accountId, { from: "2026-12", to: "2027-01" })).toEqual([]);
  });

  it("a multi-account Millennium import feeds several accounts; the mapping is remembered encrypted", async () => {
    const { budget, accountId: mainId } = await setUp();
    const savingsId = await addAccount(budget, "Savings");
    const CHECKING = "PL34 0215 8418 3495 1552 2867 9694";
    const SAVINGS = "PL12 9594 8546 4581 7280 7584 0369";
    const text = decodeStatementFile(
      new Uint8Array(
        readFileSync(resolve(__dirname, "../../../../../fixtures/bank-statements/millennium/millennium-2026-10.csv")),
      ),
    );
    const rows = parseStatementRows("millennium", (await readStatement(text)).records);
    const targets = { [CHECKING]: mainId, [SAVINGS]: savingsId };

    // As the import wizard does: one preview per Flaner account, then one import of every new row
    const { groups } = splitRowsByFileAccount(rows, targets);
    const previews = await Promise.all(
      groups.map(({ accountId, rows: groupRows }) =>
        buildImportPreview({
          rows: groupRows,
          accountId,
          fallbackCurrency: "PLN",
          mainCurrency: "PLN",
          fileName: "millennium-2026-10.csv",
          loadTransactions: (range) => getAccountTransactions(budget, accountId, range),
          getRate: () => Promise.reject(new Error("every row is in the main currency")),
        }),
      ),
    );
    const inputs = previews
      .flatMap((preview) => preview.rows)
      .map(({ transaction: { id: _previewId, ...rest } }): BudgetTransactionInput => rest);
    await importBudgetTransactions(budget, inputs);
    await rememberFileAccountMappings(budget, targets);

    const savingsRows = groups.find((group) => group.accountId === savingsId)?.rows.length ?? 0;
    expect(savingsRows).toBeGreaterThan(0);
    expect(await getAccountTransactions(budget, savingsId, { from: "2026-10", to: "2026-10" })).toHaveLength(savingsRows);
    expect(await getAccountTransactions(budget, mainId, { from: "2026-10", to: "2026-10" })).toHaveLength(30 - savingsRows);
    expect((await getBudgetProfile(budget))?.fileAccountMappings).toEqual(targets);
    expect(JSON.stringify(await read(`budget_profiles/${ME}`))).not.toContain("9694");

    // Next import skips the savings account: the remembered mapping is updated, the other entry kept
    await rememberFileAccountMappings(budget, { [SAVINGS]: null });
    expect((await getBudgetProfile(budget))?.fileAccountMappings).toEqual({ [CHECKING]: mainId, [SAVINGS]: null });
    // Re-previewing the same file per account finds only duplicates
    const again = await buildImportPreview({
      rows: groups[0].rows,
      accountId: groups[0].accountId,
      fallbackCurrency: "PLN",
      mainCurrency: "PLN",
      fileName: "millennium-2026-10.csv",
      loadTransactions: (monthRange) => getAccountTransactions(budget, groups[0].accountId, monthRange),
      getRate: () => Promise.reject(new Error("every row is in the main currency")),
    });
    expect(again.rows.every((row) => row.status !== "new")).toBe(true);
  });

  it("an import template is saved encrypted, recognizes its file, and survives other profile writes", async () => {
    const { budget, accountId } = await setUp();
    const savingsId = await addAccount(budget, "Savings");
    const text = '"Data","Kwota","Kontrahent","Tytuł"\r\n"03.11.2026","-12,50","Sklep Zielony","Zakupy"';
    const { bank, records } = await readStatement(text);
    expect(bank).toBeNull();

    const template: ImportTemplate = {
      name: "Pekao",
      header: records[0],
      columns: ["date", "amount", "payee", "description"],
      dateFormat: "DD.MM.YYYY",
      decimalSeparator: ",",
    };
    await saveImportTemplate(budget, template);
    const saved = (await getBudgetProfile(budget))?.importTemplates ?? [];
    expect(saved).toEqual([template]);
    expect(JSON.stringify(await read(`budget_profiles/${ME}`))).not.toContain("Kontrahent");

    // The next file of that kind is recognized and read by the template
    const recognized = findImportTemplate(saved, records[0]);
    expect(recognized?.name).toBe("Pekao");
    expect(recognized && parseTemplateRows(recognized, records)).toEqual([
      expect.objectContaining({ status: "ok", date: "2026-11-03", type: "expense", amount: 1250, payee: "Sklep Zielony" }),
    ]);

    // Remembering the template's account and deleting another account keep the templates
    await rememberFileAccountMappings(budget, { [importTemplateKey("Pekao")]: accountId });
    await deleteBudgetAccount(budget, savingsId);
    expect(await getBudgetProfile(budget)).toMatchObject({
      fileAccountMappings: { [importTemplateKey("Pekao")]: accountId },
      importTemplates: [template],
    });
  });

  it("fails an import as a whole when one month would exceed the size guard", async () => {
    const { budget, accountId } = await setUp();

    await expect(
      importBudgetTransactions(budget, [
        transaction(accountId, { date: "2026-10-02" }),
        transaction(accountId, { description: "x".repeat(MAX_MONTH_PAYLOAD_BYTES) }),
      ]),
    ).rejects.toThrow("planning:errors.budget.importTooLarge");
    expect(await getBudgetTransactions(budget, { from: "2026-10", to: "2026-11" })).toEqual([]);
  });

  it("denies another user", async () => {
    const { budget, accountId } = await setUp();
    const added = await addBudgetTransaction(budget, transaction(accountId));

    await signInAs(OTHER);
    await expect(getBudgetTransactions(budget, { from: "2026-11", to: "2026-11" })).rejects.toMatchObject(DENIED);
    await expect(addBudgetTransaction(budget, transaction(accountId))).rejects.toMatchObject(DENIED);
    await expect(deleteBudgetTransaction(budget, added)).rejects.toMatchObject(DENIED);
    await expect(updateOne(budget, added, { date: "2026-12-01" })).rejects.toMatchObject(DENIED);
    expect(await getBudgetTransactions({ ...budget, uid: OTHER }, { from: "2026-11", to: "2026-11" })).toEqual([]);
  });
});

describe("budget accounts", () => {
  const setUp = async () => {
    await signInAs(ME);
    const budget = await createBudget(ME, input({ mainAccount: { name: "Main", currency: "PLN" } }));
    const [main] = await getBudgetAccounts(budget);
    return { budget, mainId: main.id };
  };

  it("adds an account with an encrypted name and lists it", async () => {
    const { budget } = await setUp();

    const savings = await addBudgetAccount(budget, { name: "Secret Savings", defaultCurrency: "EUR" });

    expect(await getBudgetAccounts(budget)).toContainEqual(savings);
    const stored = await read(`budget_accounts/${savings.id}`);
    expect(JSON.stringify(stored)).not.toContain("Secret Savings");
    expect(stored).toMatchObject({ memberIds: [ME], ownerId: ME });
    expect(stored).not.toHaveProperty("hidden");
  });

  it("renames, hides and shows an account; changes its currency only while it has no transactions", async () => {
    const { budget } = await setUp();
    const { id } = await addBudgetAccount(budget, { name: "Cash", defaultCurrency: "PLN" });

    await updateBudgetAccount(budget, id, { name: "Wallet", defaultCurrency: "EUR", hidden: true });
    expect(await getBudgetAccounts(budget)).toContainEqual(
      expect.objectContaining({ id, name: "Wallet", defaultCurrency: "EUR", hidden: true }),
    );
    // Hiding is per member: stored in the encrypted profile, never on the account
    expect(await read(`budget_accounts/${id}`)).not.toHaveProperty("hidden");
    expect(await getBudgetProfile(budget)).toEqual(expect.objectContaining({ hiddenAccountIds: [id] }));

    await addBudgetTransaction(budget, monthTransaction(id));
    expect(await getBudgetAccountsWithTransactions(budget, [id])).toEqual([id]);
    await expect(updateBudgetAccount(budget, id, { defaultCurrency: "USD" })).rejects.toThrow(
      "planning:errors.budget.accountHasTransactions",
    );
    await updateBudgetAccount(budget, id, { defaultCurrency: "EUR", hidden: false });
    expect(await getBudgetAccounts(budget)).toContainEqual(expect.objectContaining({ id, defaultCurrency: "EUR", hidden: false }));
    expect(await getBudgetProfile(budget)).toEqual(expect.objectContaining({ hiddenAccountIds: [] }));
  });

  // An account as written before #277: `hidden` on the account, no `ownerId`
  const seedLegacyAccount = async (budget: UnlockedBudget, accountId: string, name: string, hidden: boolean) => {
    const accountKey = await generateDataKey();
    const path = `budget_accounts/${accountId}`;
    await seed({
      [path]: {
        memberIds: [budget.uid],
        defaultCurrency: "PLN",
        hidden,
        wrappedKeys: { [budget.uid]: Bytes.fromUint8Array(await wrapDataKey(accountKey, budget.userKey, path)) },
        payload: Bytes.fromUint8Array(await encryptJson({ name }, accountKey, path)),
        createdAt: Date.now(),
      },
    });
  };

  it("migrates accounts written before #277 at the first read: owner backfilled, hidden moved into the profile", async () => {
    const { budget, mainId } = await setUp();
    await seedLegacyAccount(budget, "legacy-cash", "Cash", false);
    await seedLegacyAccount(budget, "legacy-savings", "Savings", true);

    expect(await getBudgetAccounts(budget)).toEqual([
      expect.objectContaining({ id: mainId, name: "Main", hidden: false }),
      expect.objectContaining({ id: "legacy-cash", name: "Cash", hidden: false }),
      expect.objectContaining({ id: "legacy-savings", name: "Savings", hidden: true }),
    ]);
    for (const id of ["legacy-cash", "legacy-savings"]) {
      const stored = await read(`budget_accounts/${id}`);
      expect(stored).toMatchObject({ ownerId: ME });
      expect(stored).not.toHaveProperty("hidden");
    }
    expect(await getBudgetProfile(budget)).toEqual(expect.objectContaining({ hiddenAccountIds: ["legacy-savings"] }));

    // Migrated accounts work as before: shown again, renamed, deleted (only the owner may delete)
    await updateBudgetAccount(budget, "legacy-savings", { name: "Piggy", hidden: false });
    expect(await getBudgetAccounts(budget)).toContainEqual(
      expect.objectContaining({ id: "legacy-savings", name: "Piggy", hidden: false }),
    );
    await deleteBudgetAccount(budget, "legacy-savings");
    expect(await read("budget_accounts/legacy-savings")).toBeUndefined();
  });

  it("a locked reset still deletes accounts written before #277", async () => {
    const { budget } = await setUp();
    await seedLegacyAccount(budget, "legacy-savings", "Savings", true);

    await resetBudget(ME);

    expect(await list("budget_accounts")).toEqual({});
  });

  it("makes another account main; the main account cannot be hidden or deleted, a hidden one cannot become main", async () => {
    const { budget, mainId } = await setUp();
    const other = await addBudgetAccount(budget, { name: "Other", defaultCurrency: "PLN" });

    await expect(updateBudgetAccount(budget, mainId, { hidden: true })).rejects.toThrow(
      "planning:errors.budget.mainAccountLocked",
    );
    await expect(deleteBudgetAccount(budget, mainId)).rejects.toThrow("planning:errors.budget.mainAccountLocked");

    await setMainBudgetAccount(budget, other.id);
    expect(await getBudgetProfile(budget)).toEqual(expect.objectContaining({ mainAccountId: other.id }));

    await updateBudgetAccount(budget, mainId, { hidden: true });
    await expect(setMainBudgetAccount(budget, mainId)).rejects.toThrow(
      "planning:errors.budget.hiddenAccountCannotBeMain",
    );
  });

  it("locks the main currency once any transaction exists", async () => {
    const { budget, mainId } = await setUp();

    await setBudgetMainCurrency(budget, "EUR");
    expect(await getBudgetProfile(budget)).toEqual(expect.objectContaining({ mainCurrency: "EUR" }));

    await addBudgetTransaction(budget, monthTransaction(mainId));
    await expect(setBudgetMainCurrency(budget, "PLN")).rejects.toThrow("planning:errors.budget.mainCurrencyLocked");
  });

  it("delete cascades to the account's months and keeps other accounts' data", async () => {
    const { budget, mainId } = await setUp();
    const doomed = await addBudgetAccount(budget, { name: "Old", defaultCurrency: "PLN" });
    await updateBudgetAccount(budget, doomed.id, { hidden: true });
    const kept = await addBudgetTransaction(budget, monthTransaction(mainId));
    for (const date of ["2026-09-01", "2026-10-01", "2026-10-02", "2026-11-14"]) {
      await addBudgetTransaction(budget, monthTransaction(doomed.id, date));
    }
    expect(await countBudgetAccountTransactions(budget, doomed.id)).toBe(4);
    expect(await getBudgetAccountsWithTransactions(budget, [mainId, doomed.id])).toEqual([mainId, doomed.id]);

    await deleteBudgetAccount(budget, doomed.id);

    expect(await read(`budget_accounts/${doomed.id}`)).toBeUndefined();
    expect(Object.keys(await list("budget_months"))).toEqual([`${mainId}_2026-11`]);
    expect(await getBudgetAccounts(budget)).toEqual([expect.objectContaining({ id: mainId })]);
    expect(await getBudgetProfile(budget)).toEqual(expect.objectContaining({ hiddenAccountIds: [] }));
    expect(await getBudgetTransactions(budget, { from: "2026-01", to: "2026-12" })).toEqual([kept]);
  });

  it("denies another user", async () => {
    const { budget } = await setUp();
    const account = await addBudgetAccount(budget, { name: "Mine", defaultCurrency: "PLN" });

    await signInAs(OTHER);
    await expect(updateBudgetAccount({ ...budget, uid: OTHER }, account.id, { hidden: true })).rejects.toMatchObject(
      DENIED,
    );
    await expect(deleteBudgetAccount(budget, account.id)).rejects.toMatchObject(DENIED);
  });
});

describe("budget plans", () => {
  const setUp = async (): Promise<UnlockedBudget> => {
    await signInAs(ME);
    return createBudget(ME, input());
  };

  it("a month without a plan reads as null", async () => {
    const budget = await setUp();

    expect(await getBudgetPlan(budget, "2026-11")).toBeNull();
  });

  it("round-trips limits and planned income encrypted: no readable amount or category id is stored", async () => {
    const budget = await setUp();

    await setBudgetPlanAmount(budget, { month: "2026-11", type: "expense", categoryId: "cat-food", amount: 150075 });
    await setBudgetPlanAmount(budget, { month: "2026-11", type: "expense", categoryId: "sub-groceries", amount: 90000 });
    const saved = await setBudgetPlanAmount(budget, {
      month: "2026-11",
      type: "income",
      categoryId: "cat-salary",
      amount: 845000,
    });

    const expected = {
      month: "2026-11",
      limits: { "cat-food": 150075, "sub-groceries": 90000 },
      plannedIncome: { "cat-salary": 845000 },
    };
    expect(saved).toEqual(expected);
    expect(await getBudgetPlan(budget, "2026-11")).toEqual(expected);
    expect(await getBudgetPlan(budget, "2026-12")).toBeNull();

    const stored = await read(`budget_plans/${ME}_2026-11`);
    expect(stored).toEqual({ ownerId: ME, month: "2026-11", payload: expect.anything(), updatedAt: expect.any(Number) });
    const raw = JSON.stringify(stored);
    for (const secret of ["150075", "90000", "845000", "cat-food", "sub-groceries", "cat-salary"]) {
      expect(raw).not.toContain(secret);
    }
  });

  it("changes and removes one amount, leaving the others", async () => {
    const budget = await setUp();
    await setBudgetPlanAmount(budget, { month: "2026-11", type: "expense", categoryId: "cat-food", amount: 1000 });
    await setBudgetPlanAmount(budget, { month: "2026-11", type: "expense", categoryId: "sub-groceries", amount: 500 });

    await setBudgetPlanAmount(budget, { month: "2026-11", type: "expense", categoryId: "cat-food", amount: 2000 });
    await setBudgetPlanAmount(budget, { month: "2026-11", type: "expense", categoryId: "sub-groceries", amount: null });

    expect(await getBudgetPlan(budget, "2026-11")).toEqual({
      month: "2026-11",
      limits: { "cat-food": 2000 },
      plannedIncome: {},
    });
  });

  it("starts a month's plan once, finds the last planned month before it and dismisses banners per month", async () => {
    const budget = await setUp();
    expect(await getLastBudgetPlanBefore(budget, "2026-11")).toBeNull();

    const september = { month: "2026-09", limits: { "cat-food": 1000 }, plannedIncome: {} };
    await startBudgetPlan(budget, september);
    await startBudgetPlan(budget, { month: "2026-10", limits: {}, plannedIncome: { "cat-salary": 5000 } });
    await startBudgetPlan(budget, { month: "2026-12", limits: {}, plannedIncome: {} });
    await expect(startBudgetPlan(budget, september)).rejects.toThrow("planning:errors.budget.planAlreadyStarted");

    expect(await getLastBudgetPlanBefore(budget, "2026-11")).toEqual({
      month: "2026-10",
      limits: {},
      plannedIncome: { "cat-salary": 5000 },
    });
    expect(await getLastBudgetPlanBefore(budget, "2026-10")).toEqual(september);

    await dismissBudgetPlanRecurring(budget, { month: "2026-09", recurringId: "rec-1" });
    // Saving an amount keeps the dismissed banners
    await setBudgetPlanAmount(budget, { month: "2026-09", type: "expense", categoryId: "cat-food", amount: 2000 });
    expect(await getBudgetPlan(budget, "2026-09")).toEqual({
      month: "2026-09",
      limits: { "cat-food": 2000 },
      plannedIncome: {},
      dismissedRecurring: ["rec-1"],
    });
    expect(JSON.stringify(await read(`budget_plans/${ME}_2026-09`))).not.toContain("rec-1");
    await expect(dismissBudgetPlanRecurring(budget, { month: "2026-11", recurringId: "rec-1" })).rejects.toThrow(
      "planning:errors.budget.planMissing",
    );
  });

  it("denies another user", async () => {
    const budget = await setUp();
    await setBudgetPlanAmount(budget, { month: "2026-11", type: "expense", categoryId: "cat-food", amount: 1000 });

    await signInAs(OTHER);
    await expect(getBudgetPlan(budget, "2026-11")).rejects.toMatchObject(DENIED);
    await expect(
      setBudgetPlanAmount(budget, { month: "2026-11", type: "expense", categoryId: "cat-food", amount: 1 }),
    ).rejects.toMatchObject(DENIED);
    await expect(getBudgetPlan(budget, "2026-12")).rejects.toMatchObject(DENIED);
    await expect(getLastBudgetPlanBefore(budget, "2026-12")).rejects.toMatchObject(DENIED);
    await expect(startBudgetPlan(budget, { month: "2026-12", limits: {}, plannedIncome: {} })).rejects.toMatchObject(DENIED);
  });
});

describe("budget split-offs, exclusion and refunds", () => {
  const setUp = async () => {
    await signInAs(ME);
    const budget = await createBudget(ME, input({ mainAccount: { name: "Main", currency: "PLN" } }));
    const [main] = await getBudgetAccounts(budget);
    return { budget, mainId: main.id };
  };

  const purchaseOf = (accountId: string, date = "2026-11-14") => ({
    ...monthTransaction(accountId, date),
    amount: 10000,
    amountMain: 10000,
    categoryId: "sub-groceries",
  });

  const refundOf = (accountId: string, date: string, amount = 2000): BudgetTransactionInput => ({
    ...monthTransaction(accountId, date),
    type: "income",
    amount,
    amountMain: amount,
    payee: "Shop refund",
    categoryId: "cat-salary",
  });

  const all = (budget: UnlockedBudget) => getBudgetTransactions(budget, { from: "2026-01", to: "2026-12" });
  const byId = async (budget: UnlockedBudget, id: string): Promise<BudgetTransaction | undefined> =>
    (await all(budget)).find((stored) => stored.id === id);
  const linkOf = (refund: BudgetTransaction) => ({
    transactionId: refund.id,
    accountId: refund.accountId,
    month: refund.date.slice(0, 7),
  });

  it("imports a transaction already split (import preview); invalid parts fail the import as a whole", async () => {
    const { budget, mainId } = await setUp();
    const part = { id: "part-1", amount: 4000, categoryId: "cat-food", note: "Chemicals", excluded: false };

    const [imported] = await importBudgetTransactions(budget, [{ ...purchaseOf(mainId), splitOffs: [part] }]);
    expect((await byId(budget, imported.id))?.splitOffs).toEqual([part]);

    for (const splitOffs of [[{ ...part, amount: 0 }], [part, { ...part, id: "part-2", amount: 6000 }]]) {
      await expect(
        importBudgetTransactions(budget, [purchaseOf(mainId, "2026-11-20"), { ...purchaseOf(mainId), splitOffs }]),
      ).rejects.toThrow("planning:errors.budget.splitOffsTooLarge");
    }
    const refund = { transactionId: "r1", accountId: mainId, month: "2026-11" };
    await expect(
      importBudgetTransactions(budget, [{ ...purchaseOf(mainId), splitOffs: [{ ...part, refund }] }]),
    ).rejects.toThrow("planning:errors.budget.linkedLocked");
    expect(await all(budget)).toHaveLength(1);
  });

  it("adds, edits, excludes and removes split-offs; their sum stays below the total", async () => {
    const { budget, mainId } = await setUp();
    const purchase = await addBudgetTransaction(budget, purchaseOf(mainId));

    const lamp = await addBudgetSplitOff(budget, purchase, { amount: 3000, categoryId: "cat-food", note: "Lamp" });
    await updateBudgetSplitOff(budget, purchase, lamp.id, { amount: 2500, note: "Desk lamp", excluded: true });
    expect((await byId(budget, purchase.id))?.splitOffs).toEqual([
      { ...lamp, amount: 2500, note: "Desk lamp", excluded: true },
    ]);

    await expect(
      addBudgetSplitOff(budget, purchase, { amount: 7500, categoryId: null, note: "" }),
    ).rejects.toThrow("planning:errors.budget.splitOffsTooLarge");
    await expect(updateBudgetTransactions(budget, [{ ref: purchase, patch: { amount: 2500 } }])).rejects.toThrow(
      "planning:errors.budget.splitOffsTooLarge",
    );
    await expect(updateBudgetTransactions(budget, [{ ref: purchase, patch: { type: "income" } }])).rejects.toThrow(
      "planning:errors.budget.splitTypeLocked",
    );

    await removeBudgetSplitOff(budget, purchase, lamp.id);
    expect((await byId(budget, purchase.id))?.splitOffs).toEqual([]);
  });

  it("excludes and restores transactions in bulk", async () => {
    const { budget, mainId } = await setUp();
    const a = await addBudgetTransaction(budget, monthTransaction(mainId, "2026-10-01"));
    const b = await addBudgetTransaction(budget, monthTransaction(mainId, "2026-11-01"));

    await updateBudgetTransactions(budget, [a, b].map((ref) => ({ ref, patch: { excluded: true } })));
    expect((await all(budget)).map((stored) => stored.excluded)).toEqual([true, true]);
    await updateBudgetTransactions(budget, [a, b].map((ref) => ({ ref, patch: { excluded: false } })));
    expect((await all(budget)).map((stored) => stored.excluded)).toEqual([false, false]);
  });

  it("links a refund across months and accounts: an excluded split-off on the purchase, the refund excluded; unlink restores both", async () => {
    const { budget, mainId } = await setUp();
    const card = await addBudgetAccount(budget, { name: "Card", defaultCurrency: "PLN" });
    const purchase = await addBudgetTransaction(budget, purchaseOf(mainId, "2026-10-30"));
    const refund = await addBudgetTransaction(budget, refundOf(card.id, "2026-11-04"));

    await linkBudgetRefund(budget, { purchase, refund, amount: 2000 });

    const linkedPurchase = await byId(budget, purchase.id);
    const [refundSplitOff] = linkedPurchase?.splitOffs ?? [];
    expect(refundSplitOff).toMatchObject({
      amount: 2000,
      categoryId: "sub-groceries",
      excluded: true,
      refund: { transactionId: refund.id, accountId: card.id, month: "2026-11" },
    });
    expect(await byId(budget, refund.id)).toMatchObject({
      excluded: true,
      refundOf: { transactionId: purchase.id, accountId: mainId, month: "2026-10", splitOffId: refundSplitOff.id },
    });

    // Locked while linked
    const linkedRefund = await byId(budget, refund.id);
    if (!linkedRefund) throw new Error("refund missing");
    await expect(updateBudgetTransactions(budget, [{ ref: linkedRefund, patch: { amount: 1000 } }])).rejects.toThrow(
      "planning:errors.budget.linkedLocked",
    );
    await expect(
      updateBudgetSplitOff(budget, purchase, refundSplitOff.id, { amount: 1000 }),
    ).rejects.toThrow("planning:errors.budget.linkedLocked");
    await expect(
      updateBudgetTransactions(budget, [{ ref: purchase, patch: { date: "2026-09-30" } }]),
    ).rejects.toThrow("planning:errors.budget.linkedLocked");
    // Not even within the month
    await expect(
      updateBudgetTransactions(budget, [{ ref: linkedRefund, patch: { date: "2026-11-01" } }]),
    ).rejects.toThrow("planning:errors.budget.linkedLocked");

    await unlinkBudgetRefund(budget, linkOf(linkedRefund));
    expect((await byId(budget, purchase.id))?.splitOffs).toEqual([]);
    const released = await byId(budget, refund.id);
    expect(released?.excluded).toBe(false);
    expect(released?.refundOf).toBeUndefined();
  });

  it("carves a refund out of a split-off and returns it there on unlink", async () => {
    const { budget, mainId } = await setUp();
    const purchase = await addBudgetTransaction(budget, purchaseOf(mainId));
    const lamp = await addBudgetSplitOff(budget, purchase, { amount: 5000, categoryId: "cat-food", note: "Lamp" });
    const refund = await addBudgetTransaction(budget, refundOf(mainId, "2026-11-20", 1500));

    await linkBudgetRefund(budget, { purchase, splitOffId: lamp.id, refund, amount: 1500 });
    expect((await byId(budget, purchase.id))?.splitOffs).toEqual([
      { ...lamp, amount: 3500 },
      expect.objectContaining({ amount: 1500, categoryId: "cat-food", parentSplitOffId: lamp.id, excluded: true }),
    ]);

    await unlinkBudgetRefund(budget, linkOf(refund));
    expect((await byId(budget, purchase.id))?.splitOffs).toEqual([lamp]);
  });

  it("refuses refunds that do not qualify", async () => {
    const { budget, mainId } = await setUp();
    const purchase = await addBudgetTransaction(budget, purchaseOf(mainId, "2026-11-14"));
    const tooBig = await addBudgetTransaction(budget, refundOf(mainId, "2026-11-15", 10001));
    const expense = await addBudgetTransaction(budget, monthTransaction(mainId, "2026-11-15"));
    const refusal = "planning:errors.budget.refundNotAllowed";

    await expect(linkBudgetRefund(budget, { purchase, refund: tooBig, amount: 10001 })).rejects.toThrow(refusal);
    await expect(linkBudgetRefund(budget, { purchase, refund: expense, amount: 1000 })).rejects.toThrow(refusal);
  });

  it("links a refund of the whole price: the purchase counts nothing", async () => {
    const { budget, mainId } = await setUp();
    const purchase = await addBudgetTransaction(budget, purchaseOf(mainId, "2026-11-14"));
    const refund = await addBudgetTransaction(budget, refundOf(mainId, "2026-12-02", 10000));

    await linkBudgetRefund(budget, { purchase, refund, amount: 10000 });
    const refunded = await byId(budget, purchase.id);
    expect(refunded?.splitOffs).toEqual([expect.objectContaining({ amount: 10000, excluded: true })]);
    expect(refunded && splitRest(refunded)).toBe(0);
  });

  it("links a refund of a whole split-off dated before the purchase; unlinking gives the split-off its amount back", async () => {
    const { budget, mainId } = await setUp();
    const purchase = await addBudgetTransaction(budget, purchaseOf(mainId, "2026-11-01"));
    const lamp = await addBudgetSplitOff(budget, purchase, { amount: 5000, categoryId: "cat-food", note: "Lamp" });
    const refund = await addBudgetTransaction(budget, refundOf(mainId, "2026-10-31", 5000));

    await linkBudgetRefund(budget, { purchase, splitOffId: lamp.id, refund, amount: 5000 });
    expect((await byId(budget, purchase.id))?.splitOffs).toEqual([
      { ...lamp, amount: 0 },
      expect.objectContaining({ amount: 5000, parentSplitOffId: lamp.id, excluded: true }),
    ]);
    // The rest can still be split and the emptied split-off edited
    await addBudgetSplitOff(budget, purchase, { amount: 1000, categoryId: null, note: "Bulb" });
    await updateBudgetSplitOff(budget, purchase, lamp.id, { note: "Desk lamp" });

    await unlinkBudgetRefund(budget, linkOf(refund));
    expect((await byId(budget, purchase.id))?.splitOffs).toEqual([
      { ...lamp, note: "Desk lamp" },
      expect.objectContaining({ amount: 1000, note: "Bulb" }),
    ]);
    expect(await byId(budget, refund.id)).toMatchObject({ excluded: false });
  });

  it("links what is left of a split income; its other parts keep counting and the split stays locked until unlinked", async () => {
    const { budget, mainId } = await setUp();
    const purchase = await addBudgetTransaction(budget, purchaseOf(mainId));
    const refund = await addBudgetTransaction(budget, refundOf(mainId, "2026-11-13", 6500));
    const gift = await addBudgetSplitOff(budget, refund, { amount: 5000, categoryId: "cat-salary", note: "Gift" });

    await linkBudgetRefund(budget, { purchase, refund, amount: 1500 });
    const linked = await byId(budget, refund.id);
    expect(linked).toMatchObject({ excluded: true, splitOffs: [gift] });
    expect(linked && countedAmountMain(linked)).toBe(5000);

    const locked = "planning:errors.budget.linkedLocked";
    await expect(addBudgetSplitOff(budget, refund, { amount: 100, categoryId: null, note: "" })).rejects.toThrow(locked);
    await expect(updateBudgetSplitOff(budget, refund, gift.id, { amount: 4000 })).rejects.toThrow(locked);
    await expect(removeBudgetSplitOff(budget, refund, gift.id)).rejects.toThrow(locked);
    await updateBudgetSplitOff(budget, refund, gift.id, { amount: 5000, note: "Birthday" });

    await unlinkBudgetRefund(budget, linkOf(refund));
    const released = await byId(budget, refund.id);
    expect(released && countedAmountMain(released)).toBe(6500);
    await removeBudgetSplitOff(budget, refund, gift.id);
  });

  it("deleting either side cleans up the other, across months", async () => {
    const { budget, mainId } = await setUp();
    const purchase = await addBudgetTransaction(budget, purchaseOf(mainId, "2026-10-30"));
    const refund = await addBudgetTransaction(budget, refundOf(mainId, "2026-11-04"));
    await linkBudgetRefund(budget, { purchase, refund, amount: 2000 });

    await deleteBudgetTransaction(budget, refund);
    expect((await byId(budget, purchase.id))?.splitOffs).toEqual([]);

    const secondRefund = await addBudgetTransaction(budget, refundOf(mainId, "2026-11-05"));
    await linkBudgetRefund(budget, { purchase, refund: secondRefund, amount: 2000 });
    await deleteBudgetTransaction(budget, purchase);
    const released = await byId(budget, secondRefund.id);
    expect(released).toMatchObject({ excluded: false });
    expect(released?.refundOf).toBeUndefined();
  });

  it("removing a refund split-off unlinks the refund", async () => {
    const { budget, mainId } = await setUp();
    const purchase = await addBudgetTransaction(budget, purchaseOf(mainId, "2026-10-30"));
    const refund = await addBudgetTransaction(budget, refundOf(mainId, "2026-11-04"));
    await linkBudgetRefund(budget, { purchase, refund, amount: 2000 });
    const [refundSplitOff] = (await byId(budget, purchase.id))?.splitOffs ?? [];

    await removeBudgetSplitOff(budget, purchase, refundSplitOff.id);
    expect((await byId(budget, purchase.id))?.splitOffs).toEqual([]);
    expect(await byId(budget, refund.id)).toMatchObject({ excluded: false });
  });

  it("deleting an account unlinks refunds pointing into it", async () => {
    const { budget, mainId } = await setUp();
    const card = await addBudgetAccount(budget, { name: "Card", defaultCurrency: "PLN" });
    const purchase = await addBudgetTransaction(budget, purchaseOf(mainId, "2026-10-30"));
    const refund = await addBudgetTransaction(budget, refundOf(card.id, "2026-11-04"));
    const cardPurchase = await addBudgetTransaction(budget, purchaseOf(card.id, "2026-09-01"));
    const mainRefund = await addBudgetTransaction(budget, refundOf(mainId, "2026-09-02"));
    await linkBudgetRefund(budget, { purchase, refund, amount: 2000 });
    await linkBudgetRefund(budget, { purchase: cardPurchase, refund: mainRefund, amount: 2000 });

    await deleteBudgetAccount(budget, card.id);

    expect((await byId(budget, purchase.id))?.splitOffs).toEqual([]);
    expect(await byId(budget, mainRefund.id)).toMatchObject({ excluded: false });
    expect((await byId(budget, mainRefund.id))?.refundOf).toBeUndefined();
  });
});

describe("budget recurring transactions", () => {
  // Relative to the real today: matching looks ahead to the end of next month and an edit starts today
  const dayIn = (monthsFromNow: number, day: number) => format(setDate(addMonths(new Date(), monthsFromNow), day), "yyyy-MM-dd");
  const today = format(new Date(), "yyyy-MM-dd");
  const monthlyOn10th: RepeatRuleInput = { pattern: { frequency: "monthly", interval: 1, day: 10 }, end: { type: "never" } };

  const rent = (accountId: string, date: string): BudgetTransactionInput => ({
    ...monthTransaction(accountId, date),
    payee: "Secret Landlord",
    categoryId: "cat-food",
    amount: 250000,
    amountMain: 250000,
  });

  const setUp = async () => {
    await signInAs(ME);
    const budget = await createBudget(ME, input());
    const [account] = await getBudgetAccounts(budget);
    return { budget, accountId: account.id };
  };

  const matchedIds = async (budget: UnlockedBudget) => {
    const {
      recurring: [recurring],
    } = await getBudgetRecurring(budget);
    return Object.fromEntries(
      Object.entries(recurring.occurrences).map(([dueDate, match]) => [dueDate, match.transactionId]),
    );
  };

  it("makes a transaction the first occurrence, stores nothing readable and matches later transactions", async () => {
    const { budget, accountId } = await setUp();
    const first = await addBudgetTransaction(budget, rent(accountId, dayIn(-2, 10)));
    const later = await addBudgetTransaction(budget, rent(accountId, dayIn(-1, 12)));
    await addBudgetTransaction(budget, { ...rent(accountId, dayIn(-1, 11)), payee: "Someone else" });

    const recurring = await makeBudgetTransactionRecurring(budget, first, monthlyOn10th);

    expect(recurring).toEqual(
      expect.objectContaining({ accountId, payee: "Secret Landlord", amount: 250000, rule: expect.objectContaining({ start: first.date }) }),
    );
    expect(await matchedIds(budget)).toEqual({ [dayIn(-2, 10)]: first.id, [dayIn(-1, 10)]: later.id });
    const stored = JSON.stringify(await read(`budget_recurring/${accountId}`));
    expect(stored).not.toContain("Secret Landlord");
    expect(stored).not.toContain("250000");
    await expect(makeBudgetTransactionRecurring(budget, first, monthlyOn10th)).rejects.toThrow(
      "planning:errors.budget.alreadyRecurring",
    );
    // The first occurrence must stay within the matching window of the transaction
    const other = await addBudgetTransaction(budget, { ...rent(accountId, dayIn(-1, 1)), payee: "Other" });
    await expect(
      makeBudgetTransactionRecurring(budget, other, { pattern: { frequency: "monthly", interval: 1, day: 28 }, end: { type: "never" } }),
    ).rejects.toThrow("planning:errors.budget.recurringFirstTooFar");

    // A transaction added later matches by itself
    const next = await addBudgetTransaction(budget, rent(accountId, dayIn(0, 8)));
    expect(await matchedIds(budget)).toEqual(
      expect.objectContaining({ [dayIn(0, 10)]: next.id, [dayIn(-1, 10)]: later.id }),
    );
  });

  it("updates the matches when a matched transaction is deleted or re-dated, keeping the recurring transaction", async () => {
    const { budget, accountId } = await setUp();
    const first = await addBudgetTransaction(budget, rent(accountId, dayIn(-2, 10)));
    const later = await addBudgetTransaction(budget, rent(accountId, dayIn(-1, 12)));
    const current = await addBudgetTransaction(budget, rent(accountId, dayIn(0, 9)));
    await makeBudgetTransactionRecurring(budget, first, monthlyOn10th);

    await deleteBudgetTransaction(budget, later);
    expect(await matchedIds(budget)).toEqual({ [dayIn(-2, 10)]: first.id, [dayIn(0, 10)]: current.id });

    await updateBudgetTransactions(budget, [{ ref: current, patch: { date: dayIn(1, 11) } }]);
    expect(await matchedIds(budget)).toEqual({ [dayIn(-2, 10)]: first.id, [dayIn(1, 10)]: current.id });

    // Another category: no longer the same recurring payment
    await updateBudgetTransactions(budget, [{ ref: { ...current, date: dayIn(1, 11) }, patch: { categoryId: null } }]);
    expect(await matchedIds(budget)).toEqual({ [dayIn(-2, 10)]: first.id });
  });

  it("edits the rule from today keeping earlier matches, stops and deletes", async () => {
    const { budget, accountId } = await setUp();
    const first = await addBudgetTransaction(budget, rent(accountId, dayIn(-2, 10)));
    const recurring = await makeBudgetTransactionRecurring(budget, first, monthlyOn10th);

    const on20th: RepeatRuleInput = { pattern: { frequency: "monthly", interval: 1, day: 20 }, end: { type: "after", count: 3 } };
    await updateBudgetRecurringRule(budget, recurring, on20th);
    const {
      recurring: [edited],
    } = await getBudgetRecurring(budget);
    expect(edited.rule).toEqual(expect.objectContaining({ pattern: on20th.pattern, start: today }));
    expect(edited.rule.end).toEqual(expect.objectContaining({ type: "after", count: 3 }));
    expect(edited.occurrences[dayIn(-2, 10)].transactionId).toBe(first.id);

    await stopBudgetRecurring(budget, recurring);
    const {
      recurring: [stopped],
    } = await getBudgetRecurring(budget);
    expect(stopped.rule.end.type).toBe("until");
    // Stop never moves an earlier end later
    await updateBudgetRecurringRule(budget, recurring, { pattern: on20th.pattern, end: { type: "until", date: dayIn(-1, 1) } });
    await stopBudgetRecurring(budget, recurring);
    expect((await getBudgetRecurring(budget)).recurring[0].rule.end).toEqual({ type: "until", date: dayIn(-1, 1) });
    expect(stopped.occurrences[dayIn(-2, 10)].transactionId).toBe(first.id);

    await deleteBudgetRecurring(budget, recurring);
    expect((await getBudgetRecurring(budget)).recurring).toEqual([]);
    expect(await read(`budget_recurring/${accountId}`)).toBeUndefined();
    // The transaction stays
    expect(await getBudgetTransactions(budget, { from: "2000-01", to: "2100-12" })).toEqual([first]);
  });

  it("excludes a recurring transaction with its matched transactions, now and as new ones match (#264)", async () => {
    const { budget, accountId } = await setUp();
    const first = await addBudgetTransaction(budget, rent(accountId, dayIn(-2, 10)));
    const later = await addBudgetTransaction(budget, rent(accountId, dayIn(-1, 12)));
    const recurring = await makeBudgetTransactionRecurring(budget, first, monthlyOn10th);
    const excludedIds = async () =>
      (await getBudgetTransactions(budget, { from: "2000-01", to: "2100-12" }))
        .filter(({ excluded }) => excluded)
        .map(({ id }) => id)
        .sort();

    await setBudgetRecurringExcluded(budget, recurring, true);
    expect((await getBudgetRecurring(budget)).recurring[0].excluded).toBe(true);
    expect(await excludedIds()).toEqual([first.id, later.id].sort());
    // Excluded transactions stay matched
    expect(await matchedIds(budget)).toEqual({ [dayIn(-2, 10)]: first.id, [dayIn(-1, 10)]: later.id });

    // A new match is excluded as it matches
    const next = await addBudgetTransaction(budget, rent(accountId, dayIn(0, 9)));
    expect(await matchedIds(budget)).toEqual(expect.objectContaining({ [dayIn(0, 10)]: next.id }));
    expect(await excludedIds()).toEqual([first.id, later.id, next.id].sort());

    // Restored by hand: stays counted and matched
    await updateBudgetTransactions(budget, [{ ref: later, patch: { excluded: false } }]);
    expect(await excludedIds()).toEqual([first.id, next.id].sort());
    expect(await matchedIds(budget)).toEqual(expect.objectContaining({ [dayIn(-1, 10)]: later.id }));

    // Included again: no transaction changes
    await setBudgetRecurringExcluded(budget, recurring, false);
    expect((await getBudgetRecurring(budget)).recurring[0].excluded).toBeUndefined();
    expect(await excludedIds()).toEqual([first.id, next.id].sort());
  });

  it("excludes a transaction linked by hand to an excluded recurring transaction (#264)", async () => {
    const { budget, accountId } = await setUp();
    const first = await addBudgetTransaction(budget, rent(accountId, dayIn(-2, 10)));
    const recurring = await makeBudgetTransactionRecurring(budget, first, monthlyOn10th);
    await setBudgetRecurringExcluded(budget, recurring, true);
    // Another payee: automatic matching skips it
    const other = await addBudgetTransaction(budget, { ...rent(accountId, dayIn(-1, 20)), payee: "Bank transfer" });

    await linkBudgetRecurringOccurrence(budget, recurring, { dueDate: dayIn(-1, 10), transaction: other });

    const [stored] = (await getBudgetTransactions(budget, { from: "2000-01", to: "2100-12" })).filter(({ id }) => id === other.id);
    expect(stored.excluded).toBe(true);
    expect(await matchedIds(budget)).toEqual(expect.objectContaining({ [dayIn(-1, 10)]: other.id }));
  });

  it("dismisses a suggestion without a recurring document and keeps dismissals after the last recurring transaction goes", async () => {
    const { budget, accountId } = await setUp();
    const key = `${accountId}|expense|payee:secret landlord`;

    await dismissBudgetRecurringSuggestion(budget, { accountId, key });
    await dismissBudgetRecurringSuggestion(budget, { accountId, key });
    expect(await getBudgetRecurring(budget)).toEqual({ recurring: [], dismissedKeys: { [accountId]: [key] }, sources: {} });
    expect(JSON.stringify(await read(`budget_recurring/${accountId}`))).not.toContain("landlord");

    const first = await addBudgetTransaction(budget, rent(accountId, dayIn(-2, 10)));
    const recurring = await makeBudgetTransactionRecurring(budget, first, monthlyOn10th);
    expect((await getBudgetRecurring(budget)).dismissedKeys).toEqual({ [accountId]: [key] });

    await deleteBudgetRecurring(budget, recurring);
    expect(await getBudgetRecurring(budget)).toEqual({ recurring: [], dismissedKeys: { [accountId]: [key] }, sources: {} });
  });

  it("adds a recurring transaction from a suggestion: oldest starts it, newest gives the category, all are occurrences", async () => {
    const { budget, accountId } = await setUp();
    const oldest = await addBudgetTransaction(budget, { ...rent(accountId, dayIn(-3, 12)), categoryId: null });
    const middle = await addBudgetTransaction(budget, { ...rent(accountId, dayIn(-2, 9)), categoryId: null });
    const newest = await addBudgetTransaction(budget, rent(accountId, dayIn(-1, 10)));

    const recurring = await addBudgetRecurringFromSuggestion(budget, [newest, oldest, middle], monthlyOn10th);

    expect(recurring).toEqual(
      expect.objectContaining({ accountId, categoryId: "cat-food", rule: expect.objectContaining({ start: dayIn(-3, 10) }) }),
    );
    const expected = { [dayIn(-3, 10)]: oldest.id, [dayIn(-2, 10)]: middle.id, [dayIn(-1, 10)]: newest.id };
    expect(await matchedIds(budget)).toEqual(expected);
    // Automatic re-matching around them (another category) keeps them
    await addBudgetTransaction(budget, { ...rent(accountId, dayIn(-2, 11)), payee: "Someone else" });
    expect(await matchedIds(budget)).toEqual(expected);
    await expect(addBudgetRecurringFromSuggestion(budget, [oldest, middle, newest], monthlyOn10th)).rejects.toThrow(
      "planning:errors.budget.alreadyRecurring",
    );
  });

  it("an import creates the toggled suggestion's recurring transaction in the same write, from history and imported rows", async () => {
    const { budget, accountId } = await setUp();
    const oldest = await addBudgetTransaction(budget, { ...rent(accountId, dayIn(-3, 12)), categoryId: null });
    const middle = await addBudgetTransaction(budget, rent(accountId, dayIn(-2, 9)));

    const [imported, other] = await importBudgetTransactions(
      budget,
      [rent(accountId, dayIn(-1, 10)), { ...rent(accountId, dayIn(-1, 15)), payee: "Shop" }],
      [{ rule: monthlyOn10th, history: [oldest, middle], inputIndexes: [0] }],
    );

    const {
      recurring: [recurring],
    } = await getBudgetRecurring(budget);
    expect(recurring).toEqual(
      expect.objectContaining({ accountId, categoryId: "cat-food", rule: expect.objectContaining({ start: dayIn(-3, 10) }) }),
    );
    expect(await matchedIds(budget)).toEqual({
      [dayIn(-3, 10)]: oldest.id,
      [dayIn(-2, 10)]: middle.id,
      [dayIn(-1, 10)]: imported.id,
    });
    expect(Object.values(recurring.occurrences).map(({ transactionId }) => transactionId)).not.toContain(other.id);
  });

  it("an import without toggled rows creates no recurring transaction; a failing import creates none either", async () => {
    const { budget, accountId } = await setUp();
    const oldest = await addBudgetTransaction(budget, rent(accountId, dayIn(-3, 10)));
    const middle = await addBudgetTransaction(budget, rent(accountId, dayIn(-2, 10)));

    await importBudgetTransactions(budget, [rent(accountId, dayIn(-1, 10))]);
    expect(await getBudgetRecurring(budget)).toEqual({ recurring: [], dismissedKeys: {}, sources: {} });

    // The recurring transaction and the months are one write: a group already recurring fails the whole import
    await addBudgetRecurringFromSuggestion(budget, [oldest, middle], monthlyOn10th);
    await expect(
      importBudgetTransactions(
        budget,
        [{ ...rent(accountId, dayIn(0, 10)), payee: "Not stored" }],
        [{ rule: monthlyOn10th, history: [oldest, middle], inputIndexes: [0] }],
      ),
    ).rejects.toThrow("planning:errors.budget.alreadyRecurring");
    expect((await getBudgetRecurring(budget)).recurring).toHaveLength(1);
    const month = monthOfDate(dayIn(0, 10));
    const stored = await getBudgetTransactions(budget, { from: month, to: month });
    expect(stored.map(({ payee }) => payee)).not.toContain("Not stored");
  });

  it("links an unpaid occurrence by hand and unlinks a paid one; both stick through automatic re-matching", async () => {
    const { budget, accountId } = await setUp();
    const first = await addBudgetTransaction(budget, rent(accountId, dayIn(-2, 10)));
    const auto = await addBudgetTransaction(budget, rent(accountId, dayIn(-1, 11)));
    // Another payee, 15 days after the due date: automatic matching never picks it
    const manual = await addBudgetTransaction(budget, { ...rent(accountId, dayIn(-1, 25)), payee: "Landlord's agent" });
    const recurring = await makeBudgetTransactionRecurring(budget, first, monthlyOn10th);
    expect(await matchedIds(budget)).toEqual({ [dayIn(-2, 10)]: first.id, [dayIn(-1, 10)]: auto.id });

    await unlinkBudgetRecurringOccurrence(budget, recurring, dayIn(-1, 10));
    expect(await matchedIds(budget)).toEqual({ [dayIn(-2, 10)]: first.id });
    await expect(
      linkBudgetRecurringOccurrence(budget, recurring, { dueDate: dayIn(-1, 10), transaction: first }),
    ).rejects.toThrow("planning:errors.budget.alreadyMatched");

    await linkBudgetRecurringOccurrence(budget, recurring, { dueDate: dayIn(-1, 10), transaction: manual });
    expect(await matchedIds(budget)).toEqual({ [dayIn(-2, 10)]: first.id, [dayIn(-1, 10)]: manual.id });
    await expect(
      linkBudgetRecurringOccurrence(budget, recurring, { dueDate: dayIn(-1, 10), transaction: auto }),
    ).rejects.toThrow("planning:errors.budget.occurrenceAlreadyPaid");

    // A write near the occurrence re-matches it: the manual link stays
    await updateBudgetTransactions(budget, [{ ref: auto, patch: { description: "touched" } }]);
    expect(await matchedIds(budget)).toEqual({ [dayIn(-2, 10)]: first.id, [dayIn(-1, 10)]: manual.id });
    expect(JSON.stringify(await read(`budget_recurring/${accountId}`))).not.toContain(manual.id);

    // Deleting the linked transaction frees the occurrence; the unlinked one is never matched to it again
    await deleteBudgetTransaction(budget, manual);
    expect(await matchedIds(budget)).toEqual({ [dayIn(-2, 10)]: first.id });
  });

  it("is removed by deleting its account and by Reset budget", async () => {
    const { budget, accountId } = await setUp();
    const other = await addBudgetAccount(budget, { name: "Other", defaultCurrency: "PLN" });
    await makeBudgetTransactionRecurring(budget, await addBudgetTransaction(budget, rent(other.id, dayIn(-1, 10))), monthlyOn10th);
    await makeBudgetTransactionRecurring(budget, await addBudgetTransaction(budget, rent(accountId, dayIn(-1, 10))), monthlyOn10th);

    await deleteBudgetAccount(budget, other.id);
    expect(Object.keys(await list("budget_recurring"))).toEqual([accountId]);
    // An account without recurring transactions deletes too
    await deleteBudgetAccount(budget, (await addBudgetAccount(budget, { name: "Empty", defaultCurrency: "PLN" })).id);

    await resetBudget(ME);
    expect(await list("budget_recurring")).toEqual({});
  });

  it("denies another user", async () => {
    const { budget, accountId } = await setUp();
    const first = await addBudgetTransaction(budget, rent(accountId, dayIn(-1, 10)));
    const recurring = await makeBudgetTransactionRecurring(budget, first, monthlyOn10th);

    await signInAs(OTHER);
    await expect(getBudgetRecurring({ ...budget, uid: OTHER })).resolves.toEqual({ recurring: [], dismissedKeys: {}, sources: {} });
    await expect(getBudgetRecurring(budget)).rejects.toMatchObject(DENIED);
    await expect(deleteBudgetRecurring(budget, recurring)).rejects.toMatchObject(DENIED);
  });
});

describe("budget categorization rules", () => {
  const setUp = async () => {
    await signInAs(ME);
    const budget = await createBudget(ME, input());
    const [account] = await getBudgetAccounts(budget);
    return { budget, account };
  };

  const shop = (accountId: string, overrides: Partial<BudgetTransactionInput> = {}): BudgetTransactionInput => ({
    ...monthTransaction(accountId),
    payee: "Biedronka 1234 Warszawa",
    ...overrides,
  });

  it("a backup replaces the category tree and the rules in one write", async () => {
    const { budget } = await setUp();
    const categories: BudgetCategoryTree = {
      expense: [{ id: "fees", name: "Fees", icon: "receipt", color: 4, subcategories: [{ id: "card", name: "Card", icon: "tag" }] }],
      income: [],
    };
    const rules: BudgetRule[] = [{ type: "expense", payeeKeywords: ["opł. za kartę"], descriptionKeywords: ["prowizja"], categoryId: "card" }];

    await restoreBudgetCategoriesAndRules(budget, { categories, rules });

    expect(await getBudgetCategories(budget)).toEqual(categories);
    expect(await getBudgetRules(budget)).toEqual(rules);
  });
  it("a manual transaction with a category teaches a keyword rule, stored encrypted", async () => {
    const { budget, account } = await setUp();
    expect(await getBudgetRules(budget)).toEqual([]);

    await addBudgetTransaction(budget, shop(account.id, { categoryId: "sub-groceries", confirmed: true }));

    expect(await getBudgetRules(budget)).toEqual([
      { type: "expense", payeeKeywords: ["biedronka warszawa"], descriptionKeywords: [], categoryId: "sub-groceries" },
    ]);
    const stored = await read(`budget_rules/${ME}`);
    expect(stored).toEqual({ payload: expect.anything(), updatedAt: expect.any(Number) });
    const raw = JSON.stringify(stored);
    for (const secret of ["biedronka", "sub-groceries", "payeeKeywords"]) expect(raw).not.toContain(secret);
  });

  it("an import teaches from rows changed in the preview (confirmed), not from untouched guesses", async () => {
    const { budget, account } = await setUp();

    await importBudgetTransactions(budget, [
      shop(account.id, { payee: "Lidl", categoryId: "sub-groceries", confirmed: false }),
      shop(account.id, { payee: "Landlord", counterpartyAccount: "PL61 1090 1014", categoryId: "cat-food", confirmed: true }),
    ]);

    expect(await getBudgetRules(budget)).toEqual([
      {
        type: "expense",
        account: "6110901014",
        payeeKeywords: [],
        descriptionKeywords: [],
        categoryId: "cat-food",
        payee: "Landlord",
      },
    ]);
  });

  it("changing a category on the list teaches; confirming or clearing teaches nothing", async () => {
    const { budget, account } = await setUp();
    const guessed = await addBudgetTransaction(budget, shop(account.id, { categoryId: "cat-food", confirmed: false }));
    expect(await getBudgetRules(budget)).toEqual([]);

    await updateBudgetTransactions(budget, [{ ref: guessed, patch: { confirmed: true } }]);
    await updateBudgetTransactions(budget, [{ ref: guessed, patch: { categoryId: null, confirmed: false } }]);
    expect(await getBudgetRules(budget)).toEqual([]);

    await updateBudgetTransactions(budget, [{ ref: guessed, patch: { categoryId: "sub-groceries", confirmed: true } }]);
    // Disagreeing with the learned rule adds a narrower one (payee + description), leaving the general rule untouched
    await updateBudgetTransactions(budget, [
      { ref: guessed, patch: { categoryId: "cat-food", confirmed: true, description: "Catering 12/2026" } },
    ]);

    expect(await getBudgetRules(budget)).toEqual([
      { type: "expense", payeeKeywords: ["biedronka warszawa"], descriptionKeywords: [], categoryId: "sub-groceries" },
      { type: "expense", payeeKeywords: ["biedronka warszawa"], descriptionKeywords: ["catering"], categoryId: "cat-food" },
    ]);
  });

  it("never re-categorizes stored transactions", async () => {
    const { budget, account } = await setUp();
    const first = await addBudgetTransaction(budget, shop(account.id, { categoryId: "cat-food", confirmed: true }));
    const second = await addBudgetTransaction(budget, shop(account.id));

    await updateBudgetTransactions(budget, [{ ref: first, patch: { categoryId: "sub-groceries", confirmed: true } }]);

    const stored = await getBudgetTransactions(budget, { from: "2026-11", to: "2026-11" });
    expect(stored.find(({ id }) => id === second.id)).toMatchObject({ categoryId: null, confirmed: false });
  });

  it("Settings edits and deletes a rule", async () => {
    const { budget, account } = await setUp();
    await addBudgetTransaction(budget, shop(account.id, { categoryId: "cat-food", confirmed: true }));
    await addBudgetTransaction(budget, shop(account.id, { payee: "Rent", categoryId: "cat-food", confirmed: true }));

    const [biedronka, rent] = await getBudgetRules(budget);
    await editBudgetRule(budget, ruleId(biedronka), { payeeKeywords: ["Biedronka"], categoryId: "sub-groceries" });
    await deleteBudgetRule(budget, ruleId(rent));

    expect(await getBudgetRules(budget)).toEqual([{ type: "expense", payeeKeywords: ["biedronka"], descriptionKeywords: [], categoryId: "sub-groceries" }]);
  });

  it("denies another user", async () => {
    const { budget, account } = await setUp();
    await addBudgetTransaction(budget, shop(account.id, { categoryId: "cat-food", confirmed: true }));

    await signInAs(OTHER);
    await expect(getBudgetRules(budget)).rejects.toMatchObject(DENIED);
    await expect(deleteBudgetRule(budget, "any rule")).rejects.toMatchObject(DENIED);
  });
});

describe("budget category tree", () => {
  const today = format(new Date(), "yyyy-MM-dd");

  const shop = (accountId: string, overrides: Partial<BudgetTransactionInput> = {}): BudgetTransactionInput => ({
    ...monthTransaction(accountId),
    payee: "Biedronka 1234 Warszawa",
    categoryId: "sub-groceries",
    confirmed: true,
    ...overrides,
  });

  // Expense: Shopping (Groceries), Home (Rent); a second account; a rule, a recurring transaction and a plan on Shopping
  const setUp = async () => {
    await signInAs(ME);
    const budget = await createBudget(ME, input());
    const [main] = await getBudgetAccounts(budget);
    const card = await addBudgetAccount(budget, { name: "Card", defaultCurrency: "PLN" });
    await updateBudgetCategories(budget, (tree) =>
      addSubcategory(
        addCategory(tree, "expense", { id: "cat-home", name: "Home", icon: "house", color: 2 }),
        { type: "expense", categoryId: "cat-home" },
        { id: "sub-rent", name: "Rent" },
      ),
    );

    const groceries = await addBudgetTransaction(budget, shop(main.id, { date: "2026-10-03" }));
    const split = await addBudgetTransaction(budget, shop(card.id, { payee: "Ikea", categoryId: "cat-home" }));
    const lamp = await addBudgetSplitOff(budget, split, { amount: 300, categoryId: "cat-food", note: "Lamp" });
    const other = await addBudgetTransaction(budget, shop(card.id, { payee: "Landlord", categoryId: "sub-rent" }));
    const monthly = await addBudgetTransaction(budget, shop(main.id, { date: today, payee: "Gym", categoryId: "cat-food" }));
    await makeBudgetTransactionRecurring(budget, monthly, {
      pattern: { frequency: "monthly", interval: 1, day: Number(today.slice(8)) },
      end: { type: "never" },
    });
    await setBudgetPlanAmount(budget, { month: "2026-11", type: "expense", categoryId: "cat-food", amount: 1000 });

    return { budget, groceries, split, lamp, other, monthly };
  };

  const byId = async (budget: UnlockedBudget, id: string) =>
    (await getBudgetTransactions(budget, { from: "2026-01", to: "2099-12" })).find((stored) => stored.id === id);

  it("edits, reorders and stores the tree encrypted", async () => {
    await signInAs(ME);
    const budget = await createBudget(ME, input());

    await updateBudgetCategories(budget, (tree) =>
      addCategory(tree, "expense", { id: "cat-secret", name: "Secret hobby", icon: "gamepad-2", color: 4 }),
    );
    const saved = await updateBudgetCategories(budget, (tree) =>
      reorderCategories(tree, "expense", null, "cat-secret", "cat-food"),
    );

    expect(saved.expense.map(({ id }) => id)).toEqual(["cat-secret", "cat-food"]);
    expect(await getBudgetCategories(budget)).toEqual(saved);
    expect(JSON.stringify(await read(`budget_categories/${ME}`))).not.toContain("Secret hobby");
  });

  it("counts the transactions using a category and its subcategories, split-offs included", async () => {
    const { budget } = await setUp();

    expect(await countBudgetCategoryTransactions(budget, ["cat-food", "sub-groceries"])).toBe(3);
    expect(await countBudgetCategoryTransactions(budget, ["sub-rent"])).toBe(1);
  });

  it("with a replacement moves transactions, split-offs, recurring transactions and rules to it", async () => {
    const { budget, groceries, split, lamp, other, monthly } = await setUp();

    const tree = await deleteBudgetCategory(budget, { type: "expense", categoryId: "cat-food", replacementId: "sub-rent" });

    expect(tree.expense.map(({ id }) => id)).toEqual(["cat-home"]);
    expect(await getBudgetCategories(budget)).toEqual(tree);
    expect(await byId(budget, groceries.id)).toMatchObject({ categoryId: "sub-rent", confirmed: true });
    expect(await byId(budget, monthly.id)).toMatchObject({ categoryId: "sub-rent", confirmed: true });
    expect(await byId(budget, split.id)).toMatchObject({
      categoryId: "cat-home",
      splitOffs: [{ ...lamp, categoryId: "sub-rent" }],
    });
    expect(await byId(budget, other.id)).toMatchObject({ categoryId: "sub-rent" });
    const {
      recurring: [recurring],
    } = await getBudgetRecurring(budget);
    expect(recurring).toMatchObject({ categoryId: "sub-rent", occurrences: { [today]: { transactionId: monthly.id } } });
    expect((await getBudgetRules(budget)).map(({ payeeKeywords, categoryId }) => [payeeKeywords[0], categoryId])).toEqual(
      expect.arrayContaining([
        ["biedronka warszawa", "sub-rent"],
        ["gym", "sub-rent"],
      ]),
    );
    expect(await countBudgetCategoryTransactions(budget, ["cat-food", "sub-groceries"])).toBe(0);

    // The deleted category's limit drops out on the plan's next save; the replacement keeps its own
    const plan = await setBudgetPlanAmount(budget, { month: "2026-11", type: "expense", categoryId: "sub-rent", amount: 50 });
    expect(plan.limits).toEqual({ "sub-rent": 50 });
  });

  it("without a replacement leaves transactions Uncategorized and unconfirmed and deletes the rules", async () => {
    const { budget, groceries, split, lamp, monthly } = await setUp();

    const tree = await deleteBudgetCategory(budget, { type: "expense", categoryId: "sub-groceries", replacementId: null });

    expect(tree.expense[0]).toMatchObject({ id: "cat-food", subcategories: [] });
    expect(await byId(budget, groceries.id)).toMatchObject({ categoryId: null, confirmed: false });
    // Not on the deleted subcategory: unchanged
    expect(await byId(budget, monthly.id)).toMatchObject({ categoryId: "cat-food", confirmed: true });
    expect((await byId(budget, split.id))?.splitOffs).toEqual([lamp]);
    expect((await getBudgetRules(budget)).flatMap(({ payeeKeywords }) => payeeKeywords)).toEqual(["ikea", "landlord", "gym"]);

    await deleteBudgetCategory(budget, { type: "expense", categoryId: "cat-food", replacementId: null });
    expect((await byId(budget, split.id))?.splitOffs).toEqual([{ ...lamp, categoryId: null }]);
    expect(await byId(budget, split.id)).toMatchObject({ categoryId: "cat-home", confirmed: true });
    const {
      recurring: [recurring],
    } = await getBudgetRecurring(budget);
    expect(recurring).toMatchObject({ categoryId: null, occurrences: { [today]: { transactionId: monthly.id } } });
  });

  it("refuses a missing category or a replacement that is deleted with it or of the other type", async () => {
    const { budget } = await setUp();
    const missing = "planning:errors.budget.categoryMissing";

    await expect(
      deleteBudgetCategory(budget, { type: "expense", categoryId: "nope", replacementId: null }),
    ).rejects.toThrow(missing);
    await expect(
      deleteBudgetCategory(budget, { type: "expense", categoryId: "cat-food", replacementId: "sub-groceries" }),
    ).rejects.toThrow(missing);
    await expect(
      deleteBudgetCategory(budget, { type: "expense", categoryId: "cat-food", replacementId: "cat-salary" }),
    ).rejects.toThrow(missing);
    expect((await getBudgetCategories(budget))?.expense.map(({ id }) => id)).toEqual(["cat-food", "cat-home"]);
  });

  it("denies another user", async () => {
    const { budget } = await setUp();

    await signInAs(OTHER);
    await expect(updateBudgetCategories(budget, (tree) => tree)).rejects.toMatchObject(DENIED);
    await expect(
      deleteBudgetCategory(budget, { type: "expense", categoryId: "cat-food", replacementId: null }),
    ).rejects.toMatchObject(DENIED);
  });
});

describe("budget account invitations", () => {
  const FRIEND = "budget-friend";
  const FRIEND_2 = "budget-friend-2";
  const NO_BUDGET = "budget-friend-without-budget";
  const profile = (uid: string, username: string) => ({ uid, username, usernameLower: username.toLowerCase(), avatarUrl: "" });
  const befriend = (a: string, b: string) => ({
    [`users/${a}/friendships/${b}`]: { createdAt: 1 },
    [`users/${b}/friendships/${a}`]: { createdAt: 1 },
  });

  // The owner (ME) with a "Household" account, friends with and without a budget identity, and a stranger
  const setUp = async (ownerCurrency = "EUR") => {
    await seed({
      [`users/${ME}`]: profile(ME, "Owner"),
      [`users/${FRIEND}`]: profile(FRIEND, "Friend"),
      [`users/${FRIEND_2}`]: profile(FRIEND_2, "Friend two"),
      [`users/${NO_BUDGET}`]: profile(NO_BUDGET, "Newcomer"),
      [`users/${OTHER}`]: profile(OTHER, "Stranger"),
      ...befriend(ME, FRIEND),
      ...befriend(ME, FRIEND_2),
      ...befriend(ME, NO_BUDGET),
    });
    await signInAs(FRIEND);
    const friend = await createBudget(FRIEND, input());
    await signInAs(FRIEND_2);
    await createBudget(FRIEND_2, input());
    await signInAs(ME);
    const budget = await createBudget(ME, input({ mainCurrency: ownerCurrency }));
    const household = await addBudgetAccount(budget, { name: "Household", defaultCurrency: "PLN" });
    return { budget, friend, accountId: household.id };
  };

  // Members added behind the rules' back (a shortcut for the member-count cases; accepting is tested below)
  const seedMembers = async (accountId: string, memberIds: string[]) => {
    const account = await read(`budget_accounts/${accountId}`);
    const wrappedKey = account?.wrappedKeys[ME];
    await seed({
      [`budget_accounts/${accountId}`]: {
        ...account,
        memberIds,
        wrappedKeys: Object.fromEntries(memberIds.map((uid) => [uid, wrappedKey])),
      },
    });
  };

  const blockedOf = async (budget: UnlockedBudget, accountId: string) =>
    Object.fromEntries((await getBudgetInviteCandidates(budget, accountId)).map(({ uid, blocked }) => [uid, blocked]));

  it("invites a friend: the invitee unwraps the account key and reads the name and currency", async () => {
    const { budget, friend, accountId } = await setUp();

    await inviteToBudgetAccount(budget, accountId, FRIEND);

    const stored = await read(`budget_invitations/${accountId}_${FRIEND}`);
    expect(stored).toMatchObject({ accountId, inviterId: ME, inviteeId: FRIEND, createdAt: expect.any(Number) });
    expect(JSON.stringify(stored)).not.toContain("Household");
    if (!friend.privateKey || !stored) throw new Error("missing");
    const accountKey = await unwrapFromSender(
      { wrappedKey: stored.wrappedAccountKey.toUint8Array(), ephemeralPublicKey: stored.ephemeralPublicKey.toUint8Array() },
      friend.privateKey,
      `budget_accounts/${accountId}/${FRIEND}`,
    );
    expect(
      await decryptJson<BudgetInvitationPayload>(
        stored.payload.toUint8Array(),
        accountKey,
        `budget_invitations/${accountId}_${FRIEND}`,
      ),
    ).toEqual({ name: "Household", defaultCurrency: "PLN", mainCurrency: "EUR", memberIds: [ME] });
    // The same key as the owner's
    const account = await read(`budget_accounts/${accountId}`);
    const ownerKey = await unwrapDataKey(account?.wrappedKeys[ME].toUint8Array(), budget.userKey, `budget_accounts/${accountId}`);
    expect(await crypto.subtle.exportKey("raw", accountKey)).toEqual(await crypto.subtle.exportKey("raw", ownerKey));
  });

  it("notifies the invitee without naming the account and pins the friend's key", async () => {
    const { budget, accountId } = await setUp();

    await inviteToBudgetAccount(budget, accountId, FRIEND);

    const notification = await read(`users/${FRIEND}/notifications/budget_invitation_${accountId}`);
    expect(notification).toMatchObject({
      type: "budget_invitation",
      budgetAccountId: accountId,
      senderUid: ME,
      senderUsername: "Owner",
      read: false,
    });
    expect(JSON.stringify(notification)).not.toContain("Household");
    const published = (await read(`budget_public_keys/${FRIEND}`))?.publicKey.toUint8Array();
    expect((await getBudgetProfile(budget))?.publicKeyPins).toEqual({ [FRIEND]: await publicKeyFingerprint(published) });
  });

  it("lists the members and the pending invitations", async () => {
    const { budget, accountId } = await setUp();

    await inviteToBudgetAccount(budget, accountId, FRIEND);
    await inviteToBudgetAccount(budget, accountId, FRIEND_2);

    expect(await getBudgetAccountMembers(budget, accountId)).toEqual({
      ownerId: ME,
      members: [{ uid: ME, username: "Owner", avatarUrl: "" }],
      invitations: [
        { uid: FRIEND, username: "Friend", avatarUrl: "", createdAt: expect.any(Number) },
        { uid: FRIEND_2, username: "Friend two", avatarUrl: "", createdAt: expect.any(Number) },
      ],
    });
  });

  it("offers only friends, each with why they cannot be invited", async () => {
    const { budget, accountId } = await setUp();
    expect(await blockedOf(budget, accountId)).toEqual({ [FRIEND]: null, [FRIEND_2]: null, [NO_BUDGET]: "noBudget" });

    await inviteToBudgetAccount(budget, accountId, FRIEND);
    expect(await blockedOf(budget, accountId)).toEqual({ [FRIEND]: "invited", [FRIEND_2]: null, [NO_BUDGET]: "noBudget" });

    await seedMembers(accountId, [ME, FRIEND_2, "m3", "m4", "m5"]);
    expect(await blockedOf(budget, accountId)).toEqual({ [FRIEND]: "invited", [FRIEND_2]: "member", [NO_BUDGET]: "noBudget" });
  });

  it("blocks inviting a stranger, a friend without a budget, a member or an invited friend", async () => {
    const { budget, accountId } = await setUp();
    const invite = (uid: string) => inviteToBudgetAccount(budget, accountId, uid);
    const blocked = (reason: string) => ({ message: `planning:errors.budget.inviteBlocked.${reason}` });

    await expect(invite(OTHER)).rejects.toMatchObject(blocked("notFriend"));
    await expect(invite(NO_BUDGET)).rejects.toMatchObject(blocked("noBudget"));
    await inviteToBudgetAccount(budget, accountId, FRIEND);
    await expect(invite(FRIEND)).rejects.toMatchObject(blocked("invited"));
    await seedMembers(accountId, [ME, FRIEND_2]);
    await expect(invite(FRIEND_2)).rejects.toMatchObject(blocked("member"));
  });

  it("blocks inviting once members and pending invitations reach six", async () => {
    const { budget, accountId } = await setUp();
    await seedMembers(accountId, [ME, "m2", "m3", "m4", "m5"]);

    await inviteToBudgetAccount(budget, accountId, FRIEND);

    expect(await blockedOf(budget, accountId)).toMatchObject({ [FRIEND_2]: "full" });
    await expect(inviteToBudgetAccount(budget, accountId, FRIEND_2)).rejects.toMatchObject({
      message: "planning:errors.budget.inviteBlocked.full",
    });
  });

  it("blocks inviting when the friend's published key differs from the pin (Key change warning)", async () => {
    const { budget, accountId } = await setUp();
    await inviteToBudgetAccount(budget, accountId, FRIEND);
    const other = await addBudgetAccount(budget, { name: "Holiday", defaultCurrency: "PLN" });
    const swapped = await exportPublicKey((await generateKeyPair()).publicKey);
    await seed({ [`budget_public_keys/${FRIEND}`]: { publicKey: Bytes.fromUint8Array(swapped), createdAt: 2 } });

    await expect(inviteToBudgetAccount(budget, other.id, FRIEND)).rejects.toMatchObject({
      message: "planning:errors.budget.publicKeyChanged",
    });
    expect(await read(`budget_invitations/${other.id}_${FRIEND}`)).toBeUndefined();

    // Trusting a key other than the published one (it changed again since the warning) still fails
    await expect(
      inviteToBudgetAccount(budget, other.id, FRIEND, { trustedFingerprint: "stale" }),
    ).rejects.toMatchObject({ message: "planning:errors.budget.publicKeyChanged" });
    await inviteToBudgetAccount(budget, other.id, FRIEND, { trustedFingerprint: await publicKeyFingerprint(swapped) });

    expect(await read(`budget_invitations/${other.id}_${FRIEND}`)).toBeDefined();
    expect((await getBudgetProfile(budget))?.publicKeyPins).toEqual({ [FRIEND]: await publicKeyFingerprint(swapped) });
  });

  it("gives both members the same Safety code, and none without a readable key", async () => {
    const { budget, friend } = await setUp();
    const code = await getBudgetSafetyCode(budget, FRIEND);
    expect(code?.groups.join("")).toMatch(/^\d{20}$/);
    const published = (await read(`budget_public_keys/${FRIEND}`))?.publicKey.toUint8Array();
    expect(code?.fingerprint).toBe(await publicKeyFingerprint(published));
    expect(await getBudgetSafetyCode(budget, NO_BUDGET)).toBeNull();
    expect(await getBudgetSafetyCode(budget, OTHER)).toBeNull();

    await signInAs(FRIEND);
    expect((await getBudgetSafetyCode(friend, ME))?.groups).toEqual(code?.groups);
  });

  it("lets only the account owner invite", async () => {
    const { accountId } = await setUp();
    await seedMembers(accountId, [ME, FRIEND]);

    await signInAs(FRIEND);
    const locked = await lockedBudget(FRIEND);
    const friend = await unlockWithPassphrase(locked, "purple tractor sings loudly");
    await seed(befriend(FRIEND, FRIEND_2));
    await expect(inviteToBudgetAccount(friend, accountId, FRIEND_2)).rejects.toMatchObject({
      message: "planning:errors.budget.notAccountOwner",
    });

    await signInAs(OTHER);
    await expect(getBudgetAccountMembers({ ...friend, uid: OTHER }, accountId)).rejects.toMatchObject(DENIED);
  });

  it("cancels an invitation: the invitation and the unread notification go", async () => {
    const { budget, accountId } = await setUp();
    await inviteToBudgetAccount(budget, accountId, FRIEND);
    await inviteToBudgetAccount(budget, accountId, FRIEND_2);
    const readNotification = `users/${FRIEND_2}/notifications/budget_invitation_${accountId}`;
    await seed({ [readNotification]: { ...(await read(readNotification)), read: true } });

    await cancelBudgetInvitation(budget, accountId, FRIEND);
    await cancelBudgetInvitation(budget, accountId, FRIEND_2);

    expect(await list("budget_invitations")).toEqual({});
    expect(await read(`users/${FRIEND}/notifications/budget_invitation_${accountId}`)).toBeUndefined();
    expect(await read(readNotification)).toMatchObject({ read: true });
    expect((await getBudgetAccountMembers(budget, accountId)).invitations).toEqual([]);
    // Can be invited again
    await inviteToBudgetAccount(budget, accountId, FRIEND);
  });

  it("cancelling an invitation the invitee already rejected does nothing", async () => {
    const { budget, friend, accountId } = await setUp();
    await inviteToBudgetAccount(budget, accountId, FRIEND);
    await signInAs(FRIEND);
    await rejectBudgetInvitation(friend, accountId);

    await signInAs(ME);
    await expect(cancelBudgetInvitation(budget, accountId, FRIEND)).resolves.toBeUndefined();
    expect(await list("budget_invitations")).toEqual({});
  });

  it("lists the invitee's invitations with the account, its currency, the inviter and the members", async () => {
    const { budget, friend, accountId } = await setUp();
    await seedMembers(accountId, [ME, FRIEND_2]);
    await inviteToBudgetAccount(budget, accountId, FRIEND);

    await signInAs(FRIEND);
    expect(await getBudgetInvitations(friend)).toEqual([
      {
        accountId,
        name: "Household",
        defaultCurrency: "PLN",
        mainCurrency: "EUR",
        inviter: { uid: ME, username: "Owner", avatarUrl: "" },
        members: [
          { uid: ME, username: "Owner", avatarUrl: "" },
          { uid: FRIEND_2, username: "Friend two", avatarUrl: "" },
        ],
        createdAt: expect.any(Number),
      },
    ]);
  });

  it("lists the received invitations while the Budget is locked, without what is encrypted, also live", async () => {
    const { budget, accountId } = await setUp();
    await inviteToBudgetAccount(budget, accountId, FRIEND);
    await inviteToBudgetAccount(budget, accountId, FRIEND_2);
    const expected = [{ accountId, inviterId: ME, createdAt: expect.any(Number) }];

    await signInAs(FRIEND);
    expect(await getReceivedBudgetInvitations(FRIEND)).toEqual(expected);
    const live = await new Promise((resolve, reject) => {
      const unsubscribe = subscribeToReceivedBudgetInvitations(
        FRIEND,
        (invitations) => {
          unsubscribe();
          resolve(invitations);
        },
        reject,
      );
    });
    expect(live).toEqual(expected);
    await expect(getReceivedBudgetInvitations(FRIEND_2)).rejects.toMatchObject(DENIED);
  });

  it("blocks accepting when the invitee's main currency differs from the members'", async () => {
    const { budget, friend, accountId } = await setUp("EUR");
    await inviteToBudgetAccount(budget, accountId, FRIEND);

    await signInAs(FRIEND);
    await expect(acceptBudgetInvitation(friend, accountId)).rejects.toMatchObject({
      message: "planning:errors.budget.invitationCurrencyMismatch",
    });
    expect(await read(`budget_invitations/${accountId}_${FRIEND}`)).toBeDefined();
  });

  it("accepts: the account and its whole history appear with the invitee's own guesses; the owner is notified", async () => {
    const { budget, friend, accountId } = await setUp("PLN");
    // The friend's rules learn "Shop" -> Groceries on their own account
    await signInAs(FRIEND);
    const [friendMain] = await getBudgetAccounts(friend);
    await addBudgetTransaction(friend, { ...monthTransaction(friendMain.id), categoryId: "sub-groceries", confirmed: true });
    // The owner's history: two months and a recurring transaction, in today's (private) shape
    await signInAs(ME);
    const older = await addBudgetTransaction(budget, { ...monthTransaction(accountId, "2026-10-05"), categoryId: "cat-food", confirmed: true });
    await addBudgetTransaction(budget, { ...monthTransaction(accountId), payee: "Cinema" });
    await makeBudgetTransactionRecurring(budget, { ...older, categoryId: "cat-food" }, {
      pattern: { frequency: "monthly", interval: 1, day: 5 },
      end: { type: "never" },
    });
    await inviteToBudgetAccount(budget, accountId, FRIEND);

    await signInAs(FRIEND);
    await acceptBudgetInvitation(friend, accountId);

    expect((await getBudgetAccounts(friend)).find(({ id }) => id === accountId)).toMatchObject({
      name: "Household",
      shared: true,
      hidden: false,
    });
    const seen = (await getBudgetTransactions(friend, { from: "2026-10", to: "2026-11" })).filter(
      (transaction) => transaction.accountId === accountId,
    );
    expect(seen.map(({ payee, categoryId, confirmed }) => ({ payee, categoryId, confirmed }))).toEqual([
      { payee: "Shop", categoryId: "sub-groceries", confirmed: false },
      { payee: "Cinema", categoryId: null, confirmed: false },
    ]);
    expect((await getBudgetRecurring(friend)).recurring).toEqual([
      expect.objectContaining({ accountId, payee: "Shop", categoryId: "sub-groceries", occurrences: {} }),
    ]);
    expect(await read(`budget_accounts/${accountId}`)).toMatchObject({ memberIds: [ME, FRIEND], ownerId: ME });
    expect(await read(`budget_months/${accountId}_2026-10`)).toMatchObject({ memberIds: [ME, FRIEND] });
    expect(await read(`budget_recurring/${accountId}`)).toMatchObject({ memberIds: [ME, FRIEND] });
    expect(await getBudgetInvitations(friend)).toEqual([]);
    expect(await read(`users/${FRIEND}/notifications/budget_invitation_${accountId}`)).toBeUndefined();

    // The owner keeps their own categories and gets the outcome, without the account name
    await signInAs(ME);
    expect(
      (await getBudgetTransactions(budget, { from: "2026-10", to: "2026-11" }))
        .filter((transaction) => transaction.accountId === accountId)
        .map(({ categoryId, confirmed }) => ({ categoryId, confirmed })),
    ).toEqual([
      { categoryId: "cat-food", confirmed: true },
      { categoryId: null, confirmed: false },
    ]);
    const outcomes = Object.values(await list(`users/${ME}/notifications`));
    expect(outcomes).toEqual([
      expect.objectContaining({ type: "budget_invitation_accepted", budgetAccountId: accountId, senderUid: FRIEND }),
    ]);
    expect(JSON.stringify(outcomes)).not.toContain("Household");
  });

  it("accepts a many-month account in one batch", async () => {
    const { budget, friend, accountId } = await setUp("PLN");
    const start = new Date(2016, 11, 15);
    await importBudgetTransactions(
      budget,
      Array.from({ length: 120 }, (_, index) => monthTransaction(accountId, format(addMonths(start, index), "yyyy-MM-dd"))),
    );
    await inviteToBudgetAccount(budget, accountId, FRIEND);

    await signInAs(FRIEND);
    await acceptBudgetInvitation(friend, accountId);

    const seen = await getBudgetTransactions(friend, { from: "2016-12", to: "2026-11" });
    expect(seen.filter((transaction) => transaction.accountId === accountId)).toHaveLength(120);
  });

  it("rejects: the invitation goes, the owner is notified and nothing is shared", async () => {
    const { budget, friend, accountId } = await setUp();
    await inviteToBudgetAccount(budget, accountId, FRIEND);

    await signInAs(FRIEND);
    await rejectBudgetInvitation(friend, accountId);

    expect(await getBudgetInvitations(friend)).toEqual([]);
    expect((await getBudgetAccounts(friend)).map(({ id }) => id)).not.toContain(accountId);
    expect(await read(`users/${FRIEND}/notifications/budget_invitation_${accountId}`)).toBeUndefined();
    await signInAs(ME);
    expect(await read(`budget_accounts/${accountId}`)).toMatchObject({ memberIds: [ME] });
    expect(Object.values(await list(`users/${ME}/notifications`))).toEqual([
      expect.objectContaining({ type: "budget_invitation_rejected", budgetAccountId: accountId, senderUid: FRIEND }),
    ]);
  });

  describe("leaving and removal (ADR 0003 §7)", () => {
    // ME owns "Household" with history written while it was private; FRIEND (and FRIEND_2) join by accepting
    const shared = async (joiners = [FRIEND]) => {
      const { budget, friend, accountId } = await setUp("PLN");
      const purchase = await addBudgetTransaction(budget, {
        ...monthTransaction(accountId, "2026-10-05"),
        categoryId: "cat-food",
        confirmed: true,
      });
      await addBudgetSplitOff(budget, purchase, { amount: 100, categoryId: "cat-food", note: "" });
      await makeBudgetTransactionRecurring(budget, { ...purchase, categoryId: "cat-food" }, {
        pattern: { frequency: "monthly", interval: 1, day: 5 },
        end: { type: "never" },
      });
      const budgets: Record<string, UnlockedBudget> = { [ME]: budget, [FRIEND]: friend };
      for (const uid of joiners) {
        await signInAs(ME);
        await inviteToBudgetAccount(budget, accountId, uid);
        await signInAs(uid);
        budgets[uid] ??= await unlockWithPassphrase(await lockedBudget(uid), "purple tractor sings loudly");
        await acceptBudgetInvitation(budgets[uid], accountId);
      }
      const accountKey = await unwrapDataKey(
        (await read(`budget_accounts/${accountId}`))?.wrappedKeys[ME].toUint8Array(),
        budget.userKey,
        `budget_accounts/${accountId}`,
      );
      // The payloads as stored, as any remaining member decrypts them
      const stored = async () => {
        const month = await read(`budget_months/${accountId}_2026-10`);
        const recurring = await read(`budget_recurring/${accountId}`);
        if (!month || !recurring) throw new Error("documents missing");
        return {
          month: await decryptJson<BudgetMonthPayload>(month.payload.toUint8Array(), accountKey, `budget_months/${accountId}_2026-10`),
          recurring: await decryptJson<BudgetRecurringPayload>(recurring.payload.toUint8Array(), accountKey, `budget_recurring/${accountId}`),
          memberIds: [month.memberIds, recurring.memberIds],
        };
      };
      return { budget, budgets, accountId, purchase, stored };
    };

    // The member categorizes the shared purchase, its split-off and the recurring transaction for themselves
    const categorize = async (member: UnlockedBudget, purchase: BudgetTransactionRef) => {
      await signInAs(member.uid);
      await updateBudgetTransactions(member, [{ ref: purchase, patch: { categoryId: "sub-groceries", confirmed: true } }]);
      const [splitOff] = (await getBudgetTransactions(member, { from: "2026-10", to: "2026-10" }))[0].splitOffs ?? [];
      await updateBudgetSplitOff(member, purchase, splitOff.id, { categoryId: "sub-groceries" });
      await dismissBudgetRecurringSuggestion(member, { accountId: purchase.accountId, key: "member-key" });
    };

    it("a Co-owner leaves: the account is gone for them, their entries are stripped and the owner is notified", async () => {
      const { budget, budgets, accountId, purchase, stored } = await shared();
      const friend = budgets[FRIEND];
      await categorize(friend, purchase);
      await updateBudgetAccount(friend, accountId, { hidden: true });

      await leaveBudgetAccount(friend, accountId);

      expect((await getBudgetAccounts(friend)).map(({ id }) => id)).not.toContain(accountId);
      expect((await getBudgetProfile(friend))?.hiddenAccountIds).toEqual([]);
      expect(await getBudgetTransactions(friend, { from: "2026-10", to: "2026-10" })).toEqual([]);
      const { month, recurring, memberIds } = await stored();
      expect(memberIds).toEqual([[ME], [ME]]);
      expect(JSON.stringify({ month, recurring })).not.toContain(FRIEND);
      expect(await read(`budget_accounts/${accountId}`)).toMatchObject({ memberIds: [ME], ownerId: ME });
      expect(Object.keys((await read(`budget_accounts/${accountId}`))?.wrappedKeys ?? {})).toEqual([ME]);

      // The owner keeps their own categorizations, and the account is ordinary again
      await signInAs(ME);
      const [seen] = await getBudgetTransactions(budget, { from: "2026-10", to: "2026-10" });
      expect(seen).toMatchObject({ categoryId: "cat-food", confirmed: true, splitOffs: [expect.objectContaining({ categoryId: "cat-food" })] });
      expect((await getBudgetRecurring(budget)).recurring).toEqual([expect.objectContaining({ categoryId: "cat-food" })]);
      expect((await getBudgetAccounts(budget)).find(({ id }) => id === accountId)).toMatchObject({ shared: false, members: [] });
      const outcomes = Object.values(await list(`users/${ME}/notifications`)).filter(({ type }) => type === "budget_member_left");
      expect(outcomes).toEqual([expect.objectContaining({ budgetAccountId: accountId, senderUid: FRIEND })]);
    });

    it("the owner removes a Co-owner: the others stay and are notified", async () => {
      const { budget, budgets, accountId, purchase, stored } = await shared([FRIEND, FRIEND_2]);
      await categorize(budgets[FRIEND], purchase);
      await categorize(budgets[FRIEND_2], purchase);

      await signInAs(ME);
      await removeBudgetAccountMember(budget, accountId, FRIEND);

      const { month, recurring, memberIds } = await stored();
      expect(memberIds).toEqual([[ME, FRIEND_2], [ME, FRIEND_2]]);
      expect(JSON.stringify({ month, recurring })).not.toContain(`"${FRIEND}"`);
      expect(recurring.memberDismissedKeys).toEqual({ [FRIEND_2]: ["member-key"] });
      await signInAs(FRIEND_2);
      const [seen] = await getBudgetTransactions(budgets[FRIEND_2], { from: "2026-10", to: "2026-10" });
      expect(seen).toMatchObject({ categoryId: "sub-groceries", confirmed: true });
      expect(Object.values(await list(`users/${FRIEND_2}/notifications`))).toContainEqual(
        expect.objectContaining({ type: "budget_member_removed", budgetAccountId: accountId, senderUid: ME }),
      );
      await signInAs(FRIEND);
      expect((await getBudgetAccounts(budgets[FRIEND])).map(({ id }) => id)).not.toContain(accountId);
    });

    it("the owner cannot leave, a Co-owner cannot remove, the owner cannot remove themselves", async () => {
      const { budget, budgets, accountId } = await shared([FRIEND, FRIEND_2]);

      await signInAs(ME);
      await expect(leaveBudgetAccount(budget, accountId)).rejects.toThrow("planning:errors.budget.ownerCannotLeave");
      await expect(removeBudgetAccountMember(budget, accountId, ME)).rejects.toThrow("planning:errors.budget.memberNotFound");
      await signInAs(FRIEND);
      await expect(removeBudgetAccountMember(budgets[FRIEND], accountId, FRIEND_2)).rejects.toThrow(
        "planning:errors.budget.notAccountOwner",
      );
    });

    it("leaves a many-month account in one batch", async () => {
      const { budget, accountId } = await setUp("PLN");
      const start = new Date(2016, 11, 15);
      await importBudgetTransactions(
        budget,
        Array.from({ length: 120 }, (_, index) => monthTransaction(accountId, format(addMonths(start, index), "yyyy-MM-dd"))),
      );
      await inviteToBudgetAccount(budget, accountId, FRIEND);
      await signInAs(FRIEND);
      const friend = await unlockWithPassphrase(await lockedBudget(FRIEND), "purple tractor sings loudly");
      await acceptBudgetInvitation(friend, accountId);

      await leaveBudgetAccount(friend, accountId);

      const months = Object.values(await list("budget_months")).filter((month) => month.accountId === accountId);
      expect(months).toHaveLength(120);
      expect(months.every(({ memberIds }) => JSON.stringify(memberIds) === JSON.stringify([ME]))).toBe(true);
    });
  });

  describe("managing a shared account (#285)", () => {
    // ME owns "Household" (no month yet), shared with FRIEND
    const shared = async () => {
      const { budget, friend, accountId } = await setUp("PLN");
      await inviteToBudgetAccount(budget, accountId, FRIEND);
      await signInAs(FRIEND);
      await acceptBudgetInvitation(friend, accountId);
      await signInAs(ME);
      return { budget, friend, accountId };
    };
    const accountOf = async (member: UnlockedBudget, accountId: string) => {
      await signInAs(member.uid);
      return (await getBudgetAccounts(member)).find(({ id }) => id === accountId);
    };

    it("the owner renames it and changes its currency for every member, the currency only while it has no month", async () => {
      const { budget, friend, accountId } = await shared();

      await updateBudgetAccount(budget, accountId, { name: "Home", defaultCurrency: "EUR" });

      expect(await accountOf(friend, accountId)).toMatchObject({ name: "Home", defaultCurrency: "EUR", shared: true });
      await expect(updateBudgetAccount(friend, accountId, { name: "Mine" })).rejects.toMatchObject(DENIED);
      await signInAs(ME);
      await addBudgetTransaction(budget, monthTransaction(accountId));
      await expect(updateBudgetAccount(budget, accountId, { defaultCurrency: "PLN" })).rejects.toThrow(
        "planning:errors.budget.accountHasTransactions",
      );
    });

    it("hands ownership to a Co-owner: roles swap, the new owner is notified and manages the previous owner's invitations", async () => {
      const { budget, friend, accountId } = await shared();
      await inviteToBudgetAccount(budget, accountId, FRIEND_2);

      await transferBudgetAccountOwnership(budget, accountId, FRIEND);

      expect(await accountOf(budget, accountId)).toMatchObject({ ownerId: FRIEND });
      const outcomes = Object.values(await list(`users/${FRIEND}/notifications`)).filter(
        ({ type }) => type === "budget_ownership_transferred",
      );
      expect(outcomes).toEqual([expect.objectContaining({ budgetAccountId: accountId, senderUid: ME, read: false })]);
      // The new owner cancels the invitation the previous owner sent
      await signInAs(FRIEND);
      await cancelBudgetInvitation(friend, accountId, FRIEND_2);
      expect(await read(`budget_invitations/${accountId}_${FRIEND_2}`)).toBeUndefined();
      expect(await read(`users/${FRIEND_2}/notifications/budget_invitation_${accountId}`)).toBeUndefined();
      // The former owner is a Co-owner now: no more owner actions, and may leave
      await signInAs(ME);
      await expect(transferBudgetAccountOwnership(budget, accountId, ME)).rejects.toThrow(
        "planning:errors.budget.notAccountOwner",
      );
      await leaveBudgetAccount(budget, accountId);
      expect(await read(`budget_accounts/${accountId}`)).toMatchObject({ memberIds: [FRIEND], ownerId: FRIEND });
    });

    it("hands ownership only to another member", async () => {
      const { budget, accountId } = await shared();

      await expect(transferBudgetAccountOwnership(budget, accountId, ME)).rejects.toThrow(
        "planning:errors.budget.memberNotFound",
      );
      await expect(transferBudgetAccountOwnership(budget, accountId, FRIEND_2)).rejects.toThrow(
        "planning:errors.budget.memberNotFound",
      );
    });
  });

  describe("deleting a shared account (#286)", () => {
    // ME owns "Household" with a month and a recurring transaction, shared with FRIEND; FRIEND_2 is still invited
    const shared = async () => {
      const { budget, friend, accountId } = await setUp("PLN");
      const purchase = await addBudgetTransaction(budget, monthTransaction(accountId, "2026-10-05"));
      await makeBudgetTransactionRecurring(budget, purchase, {
        pattern: { frequency: "monthly", interval: 1, day: 5 },
        end: { type: "never" },
      });
      await inviteToBudgetAccount(budget, accountId, FRIEND);
      await signInAs(FRIEND);
      await acceptBudgetInvitation(friend, accountId);
      await signInAs(ME);
      await inviteToBudgetAccount(budget, accountId, FRIEND_2);
      return { budget, friend, accountId };
    };

    it("the owner deletes it for every member: months, recurring, invitations and the account go, every member is notified", async () => {
      const { budget, friend, accountId } = await shared();

      await deleteBudgetAccount(budget, accountId);

      expect(await read(`budget_accounts/${accountId}`)).toBeUndefined();
      expect(await read(`budget_months/${accountId}_2026-10`)).toBeUndefined();
      expect(await read(`budget_recurring/${accountId}`)).toBeUndefined();
      expect(await list("budget_invitations")).toEqual({});
      // The pending invitee's unread invitation notification goes with the invitation (#325)
      expect(await read(`users/${FRIEND_2}/notifications/budget_invitation_${accountId}`)).toBeUndefined();
      const outcomes = Object.values(await list(`users/${FRIEND}/notifications`)).filter(
        ({ type }) => type === "budget_account_deleted",
      );
      expect(outcomes).toEqual([expect.objectContaining({ budgetAccountId: accountId, senderUid: ME, read: false })]);
      // The owner is not notified of their own delete
      expect(Object.values(await list(`users/${ME}/notifications`))).not.toContainEqual(
        expect.objectContaining({ type: "budget_account_deleted" }),
      );
      await signInAs(FRIEND);
      expect((await getBudgetAccounts(friend)).map(({ id }) => id)).not.toContain(accountId);
    });

    it("keeps a pending invitee's invitation notification they already read", async () => {
      const { budget, accountId } = await shared();
      const readNotification = `users/${FRIEND_2}/notifications/budget_invitation_${accountId}`;
      await seed({ [readNotification]: { ...(await read(readNotification)), read: true } });

      await deleteBudgetAccount(budget, accountId);

      expect(await read(readNotification)).toMatchObject({ read: true });
    });

    it("a Co-owner cannot delete it", async () => {
      const { friend, accountId } = await shared();

      await signInAs(FRIEND);
      await expect(deleteBudgetAccount(friend, accountId)).rejects.toThrow("planning:errors.budget.notAccountOwner");
      expect(await read(`budget_accounts/${accountId}`)).toBeDefined();
      expect(await read(`budget_months/${accountId}_2026-10`)).toBeDefined();
    });
  });

  describe("unlocked Reset budget (#287)", () => {
    // ME owns "Household" with history, shared with FRIEND then FRIEND_2; ME has invited FRIEND to the private
    // "Savings" and FRIEND_2 has invited ME to their "Trip"
    const household = async () => {
      const { budget, friend, accountId } = await setUp("PLN");
      const purchase = await addBudgetTransaction(budget, {
        ...monthTransaction(accountId, "2026-10-05"),
        categoryId: "cat-food",
        confirmed: true,
      });
      await makeBudgetTransactionRecurring(budget, { ...purchase, categoryId: "cat-food" }, {
        pattern: { frequency: "monthly", interval: 1, day: 5 },
        end: { type: "never" },
      });
      const budgets: Record<string, UnlockedBudget> = { [ME]: budget, [FRIEND]: friend };
      for (const uid of [FRIEND, FRIEND_2]) {
        await signInAs(ME);
        await inviteToBudgetAccount(budget, accountId, uid);
        await signInAs(uid);
        budgets[uid] ??= await unlockWithPassphrase(await lockedBudget(uid), "purple tractor sings loudly");
        await acceptBudgetInvitation(budgets[uid], accountId);
      }
      const trip = await addBudgetAccount(budgets[FRIEND_2], { name: "Trip", defaultCurrency: "PLN" });
      await inviteToBudgetAccount(budgets[FRIEND_2], trip.id, ME);
      await signInAs(ME);
      const savings = await addBudgetAccount(budget, { name: "Savings", defaultCurrency: "PLN" });
      await inviteToBudgetAccount(budget, savings.id, FRIEND);
      return { budgets, accountId, savingsId: savings.id, tripId: trip.id, purchase };
    };
    const typesIn = async (uid: string) => Object.values(await list(`users/${uid}/notifications`)).map(({ type }) => type);
    const membership = async (accountId: string) => {
      const [account, month, recurring] = await Promise.all([
        read(`budget_accounts/${accountId}`),
        read(`budget_months/${accountId}_2026-10`),
        read(`budget_recurring/${accountId}`),
      ]);
      return {
        memberIds: account?.memberIds,
        ownerId: account?.ownerId,
        keyHolders: Object.keys(account?.wrappedKeys ?? {}),
        mirrored: [month?.memberIds, recurring?.memberIds],
        departed: account?.departedMemberIds,
      };
    };

    it("an owner's shared account passes to the earliest-joined Co-owner; the rest of the budget and the invitations go", async () => {
      const { budgets, accountId, savingsId, tripId } = await household();
      const publicKey = (await read(`budget_public_keys/${ME}`))?.publicKey;

      await resetBudget(ME, budgets[ME]);

      expect(await membership(accountId)).toEqual({
        memberIds: [FRIEND, FRIEND_2],
        ownerId: FRIEND,
        keyHolders: [FRIEND, FRIEND_2],
        mirrored: [[FRIEND, FRIEND_2], [FRIEND, FRIEND_2]],
      });
      expect(await read(`budget_accounts/${savingsId}`)).toBeUndefined();
      expect(await read(`budget_accounts/${tripId}`)).toBeDefined();
      expect(await list("budget_invitations")).toEqual({});
      expect(await read(`budget_public_keys/${ME}`)).toBeUndefined();
      expect(await read(`budget_keys/${ME}`)).toBeUndefined();
      // Nobody hears of the reset; the members only hear that ME left, the new owner that the account is theirs
      expect(await typesIn(FRIEND)).toEqual(
        expect.arrayContaining(["budget_member_left", "budget_ownership_transferred"]),
      );
      expect(await typesIn(FRIEND)).not.toContain("budget_invitation");
      expect(await typesIn(FRIEND_2)).toEqual(["budget_member_left"]);
      expect(await typesIn(ME)).not.toContain("budget_invitation");

      // The household keeps the data without ME's entries; the new owner manages it
      await signInAs(FRIEND);
      const [seen] = await getBudgetTransactions(budgets[FRIEND], { from: "2026-10", to: "2026-10" });
      expect(seen).toMatchObject({ payee: "Shop", categoryId: null, confirmed: false });
      expect((await getBudgetRecurring(budgets[FRIEND])).recurring).toHaveLength(1);
      await updateBudgetAccount(budgets[FRIEND], accountId, { name: "Home" });

      // The next onboarding makes a new key pair
      await signInAs(ME);
      await createBudget(ME, input());
      expect((await read(`budget_public_keys/${ME}`))?.publicKey.isEqual(publicKey)).toBe(false);
    });

    it("a Co-owner's reset leaves the account to the others, and the owner sees the Key change warning on re-inviting", async () => {
      const { budgets, accountId, tripId } = await household();

      await signInAs(FRIEND);
      await resetBudget(FRIEND, budgets[FRIEND]);

      expect(await membership(accountId)).toEqual({
        memberIds: [ME, FRIEND_2],
        ownerId: ME,
        keyHolders: [ME, FRIEND_2],
        mirrored: [[ME, FRIEND_2], [ME, FRIEND_2]],
      });
      // Only FRIEND's received invitation (to "Savings") goes
      expect(Object.keys(await list("budget_invitations"))).toEqual([`${tripId}_${ME}`]);
      expect(await typesIn(FRIEND)).not.toContain("budget_invitation");
      expect(await typesIn(ME)).toContain("budget_member_left");
      expect(await typesIn(ME)).not.toContain("budget_invitation_rejected");

      const friend = await createBudget(FRIEND, input());
      expect((await getBudgetAccounts(friend)).map(({ name }) => name)).toEqual(["Secret Bank Account"]);
      await signInAs(ME);
      await expect(inviteToBudgetAccount(budgets[ME], accountId, FRIEND)).rejects.toThrow(PUBLIC_KEY_CHANGED_ERROR);
    });

    describe("locked (#288)", () => {
      // The cleanup at the next account read reports a failure instead of failing the read
      const reportError = vi.fn();
      beforeEach(() => {
        reportError.mockClear();
        vi.stubGlobal("reportError", reportError);
      });
      // The month as stored: its bytes, and whether any per-member entry of `uid` is left in it
      const storedMonth = async (member: UnlockedBudget, accountId: string, uid: string) => {
        const path = `budget_months/${accountId}_2026-10`;
        const [account, month] = await Promise.all([read(`budget_accounts/${accountId}`), read(path)]);
        const accountKey = await unwrapDataKey(account?.wrappedKeys[member.uid].toUint8Array(), member.userKey, `budget_accounts/${accountId}`);
        const payload = await decryptJson<BudgetMonthPayload>(month?.payload.toUint8Array(), accountKey, path);
        return { bytes: month?.payload, holds: JSON.stringify(payload).includes(`"${uid}"`) };
      };

      it("counts the shared accounts a locked user would leave", async () => {
        const { budgets } = await household();

        await signInAs(FRIEND);
        expect(await countSharedBudgetAccounts(FRIEND)).toBe(1);
        // A private account does not count
        await addBudgetAccount(budgets[FRIEND], { name: "Cash", defaultCurrency: "PLN" });
        expect(await countSharedBudgetAccounts(FRIEND)).toBe(1);
      });

      it("drops a Co-owner and marks them departed; the next member to unlock strips their entries and clears the marker", async () => {
        const { budgets, accountId, purchase } = await household();
        await signInAs(FRIEND);
        await updateBudgetTransactions(budgets[FRIEND], [{ ref: purchase, patch: { categoryId: "sub-groceries", confirmed: true } }]);
        const before = await storedMonth(budgets[FRIEND], accountId, FRIEND);

        await resetBudget(FRIEND);

        expect(await membership(accountId)).toEqual({
          memberIds: [ME, FRIEND_2],
          ownerId: ME,
          keyHolders: [ME, FRIEND_2],
          mirrored: [[ME, FRIEND_2], [ME, FRIEND_2]],
          departed: [FRIEND],
        });
        expect(await read(`budget_keys/${FRIEND}`)).toBeUndefined();
        expect(await typesIn(ME)).toContain("budget_member_left");
        // Without the account key the payload stays as it was
        await signInAs(ME);
        expect(await storedMonth(budgets[ME], accountId, FRIEND)).toEqual(before);

        // The next member to unlock (here the owner, at their first account read) cleans up
        await getBudgetAccounts(budgets[ME]);

        expect((await membership(accountId)).departed).toEqual([]);
        expect(reportError).not.toHaveBeenCalled();
        expect((await storedMonth(budgets[ME], accountId, FRIEND)).holds).toBe(false);
        const [seen] = await getBudgetTransactions(budgets[ME], { from: "2026-10", to: "2026-10" });
        expect(seen).toMatchObject({ categoryId: "cat-food", confirmed: true });
      });

      it("passes an owner's shared account to the earliest-joined Co-owner and marks the owner departed", async () => {
        const { budgets, accountId, savingsId } = await household();

        await resetBudget(ME);

        expect(await membership(accountId)).toEqual({
          memberIds: [FRIEND, FRIEND_2],
          ownerId: FRIEND,
          keyHolders: [FRIEND, FRIEND_2],
          mirrored: [[FRIEND, FRIEND_2], [FRIEND, FRIEND_2]],
          departed: [ME],
        });
        expect(await read(`budget_accounts/${savingsId}`)).toBeUndefined();
        expect(await list("budget_invitations")).toEqual({});
        expect(await typesIn(FRIEND)).toEqual(expect.arrayContaining(["budget_member_left", "budget_ownership_transferred"]));

        await signInAs(FRIEND_2);
        await getBudgetAccounts(budgets[FRIEND_2]);
        expect(reportError).not.toHaveBeenCalled();
        expect((await membership(accountId)).departed).toEqual([]);
        // The new first member never sees the former owner's categorization
        await signInAs(FRIEND);
        const [seen] = await getBudgetTransactions(budgets[FRIEND], { from: "2026-10", to: "2026-10" });
        expect(seen).toMatchObject({ payee: "Shop", categoryId: null, confirmed: false });
        await updateBudgetAccount(budgets[FRIEND], accountId, { name: "Home" });
      });
    });
  });

  it("deleting an account deletes its pending invitations", async () => {
    const { budget, accountId } = await setUp();
    await inviteToBudgetAccount(budget, accountId, FRIEND);

    await deleteBudgetAccount(budget, accountId);

    expect(await list("budget_invitations")).toEqual({});
  });
});

describe("budget shared accounts: per-member categories (ADR 0003 §6)", () => {
  const PARTNER = "budget-partner";

  // ME owns a "Household" account that PARTNER joined behind the rules' back (accepting is tested with the invitations)
  const setUp = async () => {
    await signInAs(PARTNER);
    const partner = await createBudget(PARTNER, input());
    await signInAs(ME);
    const owner = await createBudget(ME, input());
    // A new account of ME's, shared with PARTNER; returns its id and key
    const sharedAccount = async (name: string) => {
      const { id } = await addBudgetAccount(owner, { name, defaultCurrency: "PLN" });
      const path = `budget_accounts/${id}`;
      const account = await read(path);
      if (!account) throw new Error("account missing");
      const key = await unwrapDataKey(account.wrappedKeys[ME].toUint8Array(), owner.userKey, path);
      await seed({
        [path]: {
          ...account,
          memberIds: [ME, PARTNER],
          wrappedKeys: { ...account.wrappedKeys, [PARTNER]: Bytes.fromUint8Array(await wrapDataKey(key, partner.userKey, path)) },
        },
      });
      return { id, key };
    };
    const { id: accountId, key: accountKey } = await sharedAccount("Household");
    const as = async (budget: UnlockedBudget) => {
      await signInAs(budget.uid);
      return budget;
    };
    // The month's payload as stored (what the other member could decrypt)
    const storedMonth = async (month = "2026-11") => {
      const data = await read(`budget_months/${accountId}_${month}`);
      if (!data) throw new Error("month missing");
      return {
        memberIds: data.memberIds,
        payload: await decryptJson<BudgetMonthPayload>(data.payload.toUint8Array(), accountKey, `budget_months/${accountId}_${month}`),
      };
    };
    const transactionsOf = async (budget: UnlockedBudget) =>
      (await getBudgetTransactions(await as(budget), { from: "2026-11", to: "2026-12" })).filter(
        (transaction) => transaction.accountId === accountId,
      );
    return { owner, partner, accountId, accountKey, as, storedMonth, transactionsOf, sharedAccount };
  };

  const categorization = ({ categoryId, confirmed, excluded }: BudgetTransaction) => ({ categoryId, confirmed, excluded });

  it("stores a private account's categorization per member too, so sharing never changes the shape", async () => {
    await signInAs(ME);
    const budget = await createBudget(ME, input());
    const [main] = await getBudgetAccounts(budget);
    await addBudgetTransaction(budget, { ...monthTransaction(main.id), categoryId: "cat-food", confirmed: true });

    const data = await read(`budget_months/${main.id}_2026-11`);
    if (!data) throw new Error("month missing");
    const { transactions } = await decryptJson<BudgetMonthPayload>(
      data.payload.toUint8Array(),
      await unwrapDataKey((await read(`budget_accounts/${main.id}`))?.wrappedKeys[ME].toUint8Array(), budget.userKey, `budget_accounts/${main.id}`),
      `budget_months/${main.id}_2026-11`,
    );
    expect(data.memberIds).toEqual([ME]);
    expect(transactions[0]).toMatchObject({ members: { [ME]: { categoryId: "cat-food", confirmed: true, excluded: false } } });
    expect(transactions[0]).not.toHaveProperty("categoryId");
    expect(main.shared).toBe(false);
  });

  it("a member makes a shared account main, hides it only for themselves and imports into it", async () => {
    const { owner, partner, accountId, as, transactionsOf } = await setUp();
    const household = async (budget: UnlockedBudget) =>
      (await getBudgetAccounts(await as(budget))).find(({ id }) => id === accountId);

    expect(await household(partner)).toMatchObject({
      shared: true,
      ownerId: ME,
      members: [expect.objectContaining({ uid: ME }), expect.objectContaining({ uid: PARTNER })],
    });
    await setMainBudgetAccount(await as(partner), accountId);
    expect((await getBudgetProfile(partner))?.mainAccountId).toBe(accountId);
    await updateBudgetAccount(await as(owner), accountId, { hidden: true });
    expect(await household(owner)).toMatchObject({ hidden: true });
    expect(await household(partner)).toMatchObject({ hidden: false });

    await importBudgetTransactions(await as(partner), [monthTransaction(accountId)]);
    expect(await transactionsOf(owner)).toEqual([expect.objectContaining({ payee: "Shop" })]);
    // Every member of a shared account keeps the same main currency
    await expect(setBudgetMainCurrency(await as(partner), "EUR")).rejects.toThrow("planning:errors.budget.mainCurrencyLocked");
  });

  it("keeps dismissed recurring suggestions per member", async () => {
    const { owner, partner, accountId, as } = await setUp();
    const dismissed = async (budget: UnlockedBudget) => (await getBudgetRecurring(await as(budget))).dismissedKeys;

    await dismissBudgetRecurringSuggestion(await as(owner), { accountId, key: "owner-key" });
    await dismissBudgetRecurringSuggestion(await as(partner), { accountId, key: "partner-key" });

    expect(await dismissed(owner)).toEqual({ [accountId]: ["owner-key"] });
    expect(await dismissed(partner)).toEqual({ [accountId]: ["partner-key"] });
  });

  it("each member reads their own category, confirmation and exclusion and writes only their own entry", async () => {
    const { owner, partner, accountId, as, storedMonth, transactionsOf } = await setUp();
    expect((await getBudgetAccounts(await as(partner))).find(({ id }) => id === accountId)).toMatchObject({ shared: true });

    const added = await addBudgetTransaction(await as(owner), {
      ...monthTransaction(accountId),
      categoryId: "cat-food",
      confirmed: true,
    });
    // No rule of the partner's matches: uncategorized, unconfirmed, counted
    expect((await transactionsOf(partner)).map(categorization)).toEqual([{ categoryId: null, confirmed: false, excluded: false }]);

    await updateBudgetTransactions(await as(partner), [
      { ref: added, patch: { categoryId: "sub-groceries", confirmed: true, excluded: true, payee: "Grocer" } },
    ]);

    expect(await transactionsOf(owner)).toEqual([
      expect.objectContaining({ payee: "Grocer", categoryId: "cat-food", confirmed: true, excluded: false }),
    ]);
    expect((await transactionsOf(partner)).map(categorization)).toEqual([
      { categoryId: "sub-groceries", confirmed: true, excluded: true },
    ]);
    const { memberIds, payload } = await storedMonth();
    expect(memberIds).toEqual([ME, PARTNER]);
    expect(payload.transactions[0]).not.toHaveProperty("categoryId");
    expect(payload.transactions[0]).toMatchObject({
      members: {
        [ME]: { categoryId: "cat-food", confirmed: true, excluded: false },
        [PARTNER]: { categoryId: "sub-groceries", confirmed: true, excluded: true },
      },
    });
  });

  it("a transaction moved to another shared account takes no member entries of the old account", async () => {
    const { owner, partner, accountId, as, sharedAccount } = await setUp();
    await as(owner);
    const { id: flatId, key: flatKey } = await sharedAccount("Flat");
    const added = await addBudgetTransaction(owner, { ...monthTransaction(accountId), categoryId: "cat-food", confirmed: true });

    await updateBudgetTransactions(await as(partner), [{ ref: added, patch: { accountId: flatId, categoryId: "sub-groceries" } }]);

    const data = await read(`budget_months/${flatId}_2026-11`);
    if (!data) throw new Error("month missing");
    const { transactions } = await decryptJson<BudgetMonthPayload>(data.payload.toUint8Array(), flatKey, `budget_months/${flatId}_2026-11`);
    expect(transactions[0]).toMatchObject({ members: { [PARTNER]: { categoryId: "sub-groceries" } } });
    expect(transactions[0]).not.toHaveProperty(`members.${ME}`);
  });

  it("fills a missing entry with the viewer's own rule guess, unconfirmed, without storing it", async () => {
    const { owner, partner, accountId, as, storedMonth, transactionsOf } = await setUp();
    // The partner's rules learn "Shop" → Groceries from a transaction on their own account
    const [partnerMain] = await getBudgetAccounts(await as(partner));
    await addBudgetTransaction(partner, { ...monthTransaction(partnerMain.id), categoryId: "sub-groceries", confirmed: true });

    await addBudgetTransaction(await as(owner), { ...monthTransaction(accountId), categoryId: "cat-food", confirmed: true });
    const other = await addBudgetTransaction(owner, { ...monthTransaction(accountId, "2026-11-20"), payee: "Cinema" });

    expect((await transactionsOf(partner)).map(({ payee, categoryId, confirmed }) => ({ payee, categoryId, confirmed }))).toEqual([
      { payee: "Shop", categoryId: "sub-groceries", confirmed: false },
      { payee: "Cinema", categoryId: null, confirmed: false },
    ]);
    // A write to the same month by the partner keeps the guess in memory only
    await updateBudgetTransactions(partner, [{ ref: other, patch: { confirmed: true } }]);
    const [shop] = (await storedMonth()).payload.transactions;
    expect(shop).toMatchObject({ members: { [ME]: { categoryId: "cat-food" } } });
    expect(shop).not.toHaveProperty(`members.${PARTNER}`);
  });

  it("applies a linked refund's exclusion to every member and keeps links within the shared account", async () => {
    const { owner, partner, accountId, as, transactionsOf } = await setUp();
    await as(owner);
    const [main] = (await getBudgetAccounts(owner)).filter(({ id }) => id !== accountId);
    const purchase = await addBudgetTransaction(owner, { ...monthTransaction(accountId), amount: 5000, amountMain: 5000, categoryId: "cat-food" });
    const refund = await addBudgetTransaction(owner, {
      ...monthTransaction(accountId, "2026-11-20"),
      type: "income",
      payee: "Shop refund",
    });
    const privateRefund = await addBudgetTransaction(owner, { ...monthTransaction(main.id, "2026-11-21"), type: "income" });
    const privatePurchase = await addBudgetTransaction(owner, { ...monthTransaction(main.id, "2026-11-01"), amount: 5000, amountMain: 5000 });

    const notAllowed = { message: "planning:errors.budget.refundNotAllowed" };
    await expect(linkBudgetRefund(owner, { purchase, refund: privateRefund, amount: 1000 })).rejects.toMatchObject(notAllowed);
    await expect(linkBudgetRefund(owner, { purchase: privatePurchase, refund, amount: 1000 })).rejects.toMatchObject(notAllowed);

    await linkBudgetRefund(owner, { purchase, refund, amount: 1000 });

    const seen = await transactionsOf(partner);
    expect(seen.find(({ id }) => id === refund.id)).toMatchObject({ excluded: true });
    expect(seen.find(({ id }) => id === purchase.id)?.splitOffs).toEqual([
      expect.objectContaining({ amount: 1000, excluded: true, refund: expect.objectContaining({ transactionId: refund.id }) }),
    ]);
  });

  it("resolves split-offs and recurring transactions per member", async () => {
    const { owner, partner, accountId, as, storedMonth, transactionsOf } = await setUp();
    await as(owner);
    const added = await addBudgetTransaction(owner, {
      ...monthTransaction(accountId, "2026-11-10"),
      amount: 5000,
      amountMain: 5000,
      payee: "Landlord",
      categoryId: "cat-food",
      confirmed: true,
    });
    const splitOff = await addBudgetSplitOff(owner, added, { amount: 1000, categoryId: "cat-food", note: "Snacks" });
    await makeBudgetTransactionRecurring(owner, { ...added, categoryId: "cat-food" }, {
      pattern: { frequency: "monthly", interval: 1, day: 10 },
      end: { type: "never" },
    });

    expect((await transactionsOf(partner))[0].splitOffs).toEqual([expect.objectContaining({ id: splitOff.id, categoryId: null })]);
    await updateBudgetSplitOff(partner, added, splitOff.id, { categoryId: "sub-groceries", excluded: true });

    expect((await transactionsOf(owner))[0].splitOffs).toEqual([
      expect.objectContaining({ categoryId: "cat-food", excluded: false, note: "Snacks" }),
    ]);
    expect((await transactionsOf(partner))[0].splitOffs).toEqual([
      expect.objectContaining({ categoryId: "sub-groceries", excluded: true }),
    ]);
    expect((await storedMonth()).payload.transactions[0].splitOffs?.[0]).toMatchObject({
      members: { [ME]: { categoryId: "cat-food", excluded: false }, [PARTNER]: { categoryId: "sub-groceries", excluded: true } },
    });

    // Matches are per member: the partner has none (no category of theirs), and their writes never touch the owner's
    const { recurring: partnerRecurring } = await getBudgetRecurring(await as(partner));
    expect(partnerRecurring).toEqual([expect.objectContaining({ accountId, payee: "Landlord", categoryId: null, occurrences: {} })]);
    await updateBudgetTransactions(partner, [{ ref: added, patch: { categoryId: "sub-groceries" } }]);
    await stopBudgetRecurring(partner, partnerRecurring[0]);
    const { recurring: ownerRecurring } = await getBudgetRecurring(await as(owner));
    expect(ownerRecurring).toEqual([
      expect.objectContaining({
        categoryId: "cat-food",
        occurrences: { "2026-11-10": expect.objectContaining({ transactionId: added.id }) },
        rule: expect.objectContaining({ end: expect.objectContaining({ type: "until" }) }),
      }),
    ]);

    const stored = await read(`budget_recurring/${accountId}`);
    expect(stored?.memberIds).toEqual([ME, PARTNER]);
  });

  describe("recurring sync (#326)", () => {
    // Relative to the real today: the sync looks back from it
    const dayIn = (monthsFromNow: number, day: number) => format(setDate(addMonths(new Date(), monthsFromNow), day), "yyyy-MM-dd");
    const landlord = (accountId: string, date: string): BudgetTransactionInput => ({
      ...monthTransaction(accountId, date),
      payee: "Landlord",
      categoryId: "cat-food",
      confirmed: true,
    });
    const monthly = { pattern: { frequency: "monthly", interval: 1, day: 10 }, end: { type: "never" } } as const;

    // The member's sync with what their views would have cached
    const sync = async (budget: UnlockedBudget, sharedAccountIds: string[]) => {
      const loaded: string[] = [];
      const result = await syncSharedRecurring(budget, {
        data: await getBudgetRecurring(budget),
        sharedAccountIds,
        loadMonth: (month) => {
          loaded.push(month);
          return getBudgetTransactions(budget, { from: month, to: month });
        },
      });
      return { result, loaded };
    };
    const paidIds = async (budget: UnlockedBudget) =>
      (await getBudgetRecurring(budget)).recurring.map(({ occurrences }) =>
        Object.fromEntries(Object.entries(occurrences).map(([dueDate, match]) => [dueDate, match.transactionId])),
      );

    it("matches another member's transactions for a member without an entry, and writes only their own entry", async () => {
      const { owner, partner, accountId, accountKey, as } = await setUp();
      const storedEntries = async () => {
        const data = await read(`budget_recurring/${accountId}`);
        if (!data) throw new Error("recurring missing");
        const path = `budget_recurring/${accountId}`;
        return { data, ...(await decryptJson<BudgetRecurringPayload>(data.payload.toUint8Array(), accountKey, path)).recurring[0] };
      };
      await as(owner);
      const first = await addBudgetTransaction(owner, landlord(accountId, dayIn(-2, 10)));
      await makeBudgetTransactionRecurring(owner, first, monthly);
      const later = await addBudgetTransaction(owner, landlord(accountId, dayIn(-1, 10)));
      const ownerBefore = (await storedEntries()).members[ME];

      expect(await paidIds(await as(partner))).toEqual([{}]);
      expect((await sync(partner, [accountId])).result).toEqual({ months: [] });

      expect(await paidIds(partner)).toEqual([{ [dayIn(-2, 10)]: first.id, [dayIn(-1, 10)]: later.id }]);
      const { members, data } = await storedEntries();
      expect(members[ME]).toEqual(ownerBefore);
      expect(members[PARTNER]).toMatchObject({ categoryId: null });

      // Nothing new: nothing is written
      expect((await sync(partner, [accountId])).result).toBeNull();
      expect((await read(`budget_recurring/${accountId}`))?.payload.isEqual(data.payload)).toBe(true);
      // Only shared accounts are synced: none given, no month is read
      expect((await sync(partner, [])).loaded).toEqual([]);
    });

    it("gives a member without an entry their own category of the source transaction, not a guess", async () => {
      const { owner, partner, accountId, as } = await setUp();
      await as(owner);
      const first = await addBudgetTransaction(owner, landlord(accountId, dayIn(-2, 10)));
      await makeBudgetTransactionRecurring(owner, first, monthly);
      const later = await addBudgetTransaction(owner, landlord(accountId, dayIn(-1, 10)));
      // The partner files them under two categories of theirs
      await updateBudgetTransactions(await as(partner), [
        { ref: first, patch: { categoryId: "cat-food" } },
        { ref: later, patch: { categoryId: "sub-groceries" } },
      ]);

      await sync(partner, [accountId]);

      const [recurring] = (await getBudgetRecurring(partner)).recurring;
      expect(recurring.categoryId).toBe("cat-food");
      // The later one is in another category of the partner's: unpaid for them, paid for the owner
      expect(await paidIds(partner)).toEqual([{ [dayIn(-2, 10)]: first.id }]);
      expect(await paidIds(await as(owner))).toEqual([{ [dayIn(-2, 10)]: first.id, [dayIn(-1, 10)]: later.id }]);
    });

    it("excludes new matches of an excluded one for the member only and never re-matches a hand unlink", async () => {
      const { owner, partner, accountId, as } = await setUp();
      await as(owner);
      const first = await addBudgetTransaction(owner, landlord(accountId, dayIn(-3, 10)));
      await makeBudgetTransactionRecurring(owner, first, monthly);
      await sync(await as(partner), [accountId]);
      await setBudgetRecurringExcluded(partner, (await getBudgetRecurring(partner)).recurring[0], true);

      await as(owner);
      const second = await addBudgetTransaction(owner, landlord(accountId, dayIn(-2, 10)));
      const third = await addBudgetTransaction(owner, landlord(accountId, dayIn(-1, 10)));
      const { result } = await sync(await as(partner), [accountId]);

      expect(result?.months.sort()).toEqual([monthOfDate(second.date), monthOfDate(third.date)]);
      expect(await paidIds(partner)).toEqual([
        { [dayIn(-3, 10)]: first.id, [dayIn(-2, 10)]: second.id, [dayIn(-1, 10)]: third.id },
      ]);
      const range = { from: monthOfDate(first.date), to: monthOfDate(third.date) };
      expect((await getBudgetTransactions(partner, range)).map(({ excluded }) => excluded)).toEqual([true, true, true]);
      expect((await getBudgetTransactions(await as(owner), range)).map(({ excluded }) => excluded)).toEqual([false, false, false]);

      await unlinkBudgetRecurringOccurrence(await as(partner), (await getBudgetRecurring(partner)).recurring[0], dayIn(-2, 10));
      expect((await sync(partner, [accountId])).result).toBeNull();
      expect(await paidIds(partner)).toEqual([{ [dayIn(-3, 10)]: first.id, [dayIn(-1, 10)]: third.id }]);
    });
  });
});
