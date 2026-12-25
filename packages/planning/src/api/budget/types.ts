import type { Bytes } from "firebase/firestore";

// ---------------------------------------------------------------------------
// Domain objects (decrypted). Only the budget API module turns them into documents.
// ---------------------------------------------------------------------------

export const BUDGET_CATEGORY_TYPES = ["expense", "income"] as const;

export type BudgetCategoryType = (typeof BUDGET_CATEGORY_TYPES)[number];

/** Curated Lucide icon names (kebab-case) a category or subcategory can carry. */
export const BUDGET_CATEGORY_ICONS = [
  "shopping-bag", "smile", "house", "user", "landmark", "gift", "receipt", "music", "car", "briefcase",
  "heart-pulse", "piggy-bank", "wallet", "award", "handshake", "tag", "trending-up", "percent", "undo-2", "banknote",
  "circle-ellipsis", "utensils", "plane", "bus", "graduation-cap", "dumbbell", "paw-print", "shirt", "baby", "coffee",
  "book-open", "gamepad-2",
  // #340: more choice, mostly for subcategories. Append only: stored trees reference these names.
  "shopping-cart", "newspaper", "spray-can", "palette", "laptop", "wine", "toy-brick", "backpack", "key-round", "sofa",
  "sprout", "paint-roller", "wrench", "hammer", "sparkles", "car-taxi-front", "scissors", "bath", "hand-coins", "umbrella",
  "file-text", "shield-check", "shield-plus", "hand-heart", "party-popper", "clapperboard", "zap", "flame", "wifi", "smartphone",
  "phone", "tv", "droplet", "waves", "credit-card", "mic-vocal", "dices", "popcorn", "ticket", "fuel",
  "square-parking", "droplets", "receipt-text", "train-front", "bike", "megaphone", "scale", "server", "printer", "package",
  "test-tube", "pill", "glasses", "stethoscope", "gavel", "repeat", "coins",
] as const;

export type BudgetCategoryIcon = (typeof BUDGET_CATEGORY_ICONS)[number];

/** Indexes of the `--chart-N` colour tokens a main category can carry. */
export const CHART_COLOR_INDEXES = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export type ChartColorIndex = (typeof CHART_COLOR_INDEXES)[number];

/** Uses its parent's icon and colour. */
export type BudgetSubcategory = {
  id: string;
  name: string;
  /** Its own icon; absent (older trees, a new one left as is): the parent's. The colour is always the parent's. */
  icon?: BudgetCategoryIcon;
};

export type BudgetCategory = {
  id: string;
  name: string;
  icon: BudgetCategoryIcon;
  color: ChartColorIndex;
  /** In the user's order. */
  subcategories: BudgetSubcategory[];
};

/** The user's two trees, each in the user's order. */
export type BudgetCategoryTree = Record<BudgetCategoryType, BudgetCategory[]>;

/** A category or subcategory in one of the two trees. */
export type BudgetCategoryRef = { type: BudgetCategoryType; categoryId: string };

/** One tree edit (add, rename, icon / colour, reorder; `utils/categoryTree`), applied to the stored tree. */
export type BudgetCategoryTreeChange = (tree: BudgetCategoryTree) => BudgetCategoryTree;

/**
 * Deletes a category (with its subcategories) or a subcategory. With a replacement (a category or subcategory of the
 * same type that is not deleted) its transactions, split-offs, recurring transactions and rules move to it; without
 * one they lose their category (transactions also become unconfirmed) and its rules are deleted.
 */
export type BudgetCategoryDeleteInput = BudgetCategoryRef & { replacementId: string | null };

export type BudgetProfile = {
  mainCurrency: string;
  mainAccountId: string;
  /** Bank file account (number as written in the file) → Flaner account id, or `null` when its rows are skipped; remembered between imports. */
  fileAccountMappings: Record<string, string | null>;
  /** Column mappings for CSV files of banks not recognized automatically, by name. Absent in profiles saved before #175. */
  importTemplates?: ImportTemplate[];
  /** The accounts this user hid (per member, #277). Absent until the user first hides an account. */
  hiddenAccountIds?: string[];
  /**
   * Friend uid → fingerprint of the public key pinned at the first share with them (trust on first use, ADR 0003 §3).
   * Absent until the user first invites a friend.
   */
  publicKeyPins?: Record<string, string>;
};

/** What a CSV column holds when a file is read through an import template; `ignore` drops it. */
export const IMPORT_COLUMN_ROLES = [
  "ignore",
  "date",
  "amount",
  "debit",
  "credit",
  "payee",
  "description",
  "kind",
  "counterpartyAccount",
  "currency",
  /** The file's own account or card number: a multi-account file is split per account (#334). At most one. */
  "account",
] as const;

export type ImportColumnRole = (typeof IMPORT_COLUMN_ROLES)[number];

/** Date layouts an import template can read (day and month may have one digit; a trailing time is ignored). */
export const IMPORT_DATE_FORMATS = [
  "YYYY-MM-DD",
  "DD.MM.YYYY",
  "DD-MM-YYYY",
  "DD/MM/YYYY",
  "MM/DD/YYYY",
  "YYYY/MM/DD",
  "YYYY.MM.DD",
] as const;

export type ImportDateFormat = (typeof IMPORT_DATE_FORMATS)[number];

export const IMPORT_DECIMAL_SEPARATORS = [",", "."] as const;

export type ImportDecimalSeparator = (typeof IMPORT_DECIMAL_SEPARATORS)[number];

/**
 * A saved column mapping (GLOSSARY → Import template): reads any CSV whose header row equals `header`. Names are
 * unique, case-insensitively. Stored encrypted in the budget profile.
 */
export type ImportTemplate = {
  name: string;
  /** The file's header row, trimmed: a file with the same header is recognized by this template. */
  header: string[];
  /** One role per header column. */
  columns: ImportColumnRole[];
  dateFormat: ImportDateFormat;
  decimalSeparator: ImportDecimalSeparator;
};

export type BudgetAccount = {
  id: string;
  name: string;
  defaultCurrency: string;
  /** Per member: read from the user's encrypted profile (`BudgetProfile.hiddenAccountIds`), never from the account. */
  hidden: boolean;
  /** A Shared account: it has more than one Account member (ADR 0003). */
  shared: boolean;
  /** The Account owner, one of `members`. */
  ownerId: string;
  /** Account members in join order; profiles (names, avatars) are read only for a shared account, else empty. */
  members: BudgetPerson[];
  createdAt: number;
};

/** A new account; the API gives it its id and key. */
export type BudgetAccountInput = Pick<BudgetAccount, "name" | "defaultCurrency">;

/** What Settings can change on an account; omitted fields stay as they are. */
export type BudgetAccountChanges = Partial<Pick<BudgetAccount, "name" | "defaultCurrency" | "hidden">>;

/** At most this many Account members per account; pending invitations count toward it (ADR 0003). */
export const MAX_BUDGET_ACCOUNT_MEMBERS = 6;

/** A person on an account's member list: a profile (empty name / avatar when the profile is gone). */
export type BudgetPerson = { uid: string; username: string; avatarUrl?: string };

/** An account's member list (Members panel): members in join order and the pending invitations, oldest first. */
export type BudgetAccountMembers = {
  /** The Account owner, one of `members`. */
  ownerId: string;
  members: BudgetPerson[];
  invitations: (BudgetPerson & { createdAt: number })[];
};

/** Why a friend cannot be invited to an account; `null`: they can. */
export type BudgetInviteBlock = "noBudget" | "member" | "invited" | "full" | null;

/** A pending invitation as the invitee sees it (invitation dialog), opened with their private key. */
export type BudgetReceivedInvitation = Omit<BudgetInvitationPayload, "memberIds"> & {
  accountId: string;
  inviter: BudgetPerson;
  members: BudgetPerson[];
  createdAt: number;
};

/** A pending invitation as the invitee sees it while their Budget is locked: the account's name is encrypted. */
export type BudgetPendingInvitation = Pick<BudgetInvitationDoc, "accountId" | "inviterId" | "createdAt">;

/** A friend in the invite dialog. */
export type BudgetInviteCandidate = BudgetPerson & { blocked: BudgetInviteBlock };

/** The Safety code with another member or friend (4 groups of 5 digits) and the fingerprint of their published key. */
export type BudgetSafetyCode = { groups: string[]; fingerprint: string };

/** A user's stored keys, still locked: pass it to an unlock function. */
export type LockedBudget = {
  uid: string;
  keyId: string;
  salt: Uint8Array;
  iterations: number;
  passphraseWrappedKey: Uint8Array;
  recoveryWrappedKey: Uint8Array;
  /** Missing on keys written before #278, until the first unlock creates the key pair. */
  wrappedPrivateKey?: Uint8Array;
};

/** The unlocked user key, held in memory only (Budget context). Every read / write of budget data takes it. */
export type UnlockedBudget = {
  uid: string;
  /** Identifies the user key; changes only when the budget is reset. */
  keyId: string;
  userKey: CryptoKey;
  /**
   * The private key of the budget identity (ADR 0003), non-extractable. Missing when this unlock could not unwrap
   * it or create the key pair (offline, error): the next unlock tries again. A remembered device stores no private key.
   */
  privateKey?: CryptoKey;
};

/** Onboarding's result: the unlocked budget plus the stored keys just written (as `getLockedBudget` reads them). */
export type CreatedBudget = UnlockedBudget & { locked: LockedBudget };

/**
 * A categorization rule (GLOSSARY → Categorization rule): transactions of one type from this counterparty — by account
 * number, or by payee keywords — and, optionally, with these description keywords get this category. Every keyword
 * must start a word in its field. Identified by type, account and both keyword sets (`ruleId`); learned from the
 * user's category choices, never added by hand. The rules are stored oldest → newest (the latest wins a full tie).
 */
export type BudgetRule = {
  type: BudgetCategoryType;
  /** Counterparty account number (`normalizeAccountNumber`). When set, `payeeKeywords` is empty and `payee` only a label. */
  account?: string;
  /** Each must start a word in the payee. At least one when there is no `account`. */
  payeeKeywords: string[];
  /** Each must start a word in the description. 0..n. */
  descriptionKeywords: string[];
  categoryId: string;
  /** Rules tab label: the payee of the transaction that taught the rule. */
  payee?: string;
};

/** Settings → Rules: a rule's new category and / or keywords; `account: false` drops its account number. */
export type BudgetRuleChanges = Partial<Pick<BudgetRule, "categoryId" | "payeeKeywords" | "descriptionKeywords">> & {
  account?: false;
};

/** A calendar month, `YYYY-MM`. */
export type BudgetMonth = string;

/** Where a linked transaction is stored: its id, account and month (a link may cross months and accounts). */
export type BudgetLinkRef = {
  transactionId: string;
  accountId: string;
  month: BudgetMonth;
};

/**
 * A part of a transaction counted under its own category (GLOSSARY → Split-off). `amount` is in the transaction's
 * currency and carved out of it: the transaction itself counts its total minus its split-offs.
 */
export type BudgetSplitOff = {
  id: string;
  amount: number;
  /** A category or subcategory id of the transaction's type; `null` reads as Uncategorized. */
  categoryId: string | null;
  note: string;
  excluded: boolean;
  /** A refund split-off: the linked refund (GLOSSARY → Linked refund). Always excluded; its amount is locked while linked. */
  refund?: BudgetLinkRef;
  /** A refund split-off carved out of another split-off: unlinking returns the amount to it (when it still exists). */
  parentSplitOffId?: string;
};

/** What the split-off dialog edits; the API gives a new split-off its id. */
export type BudgetSplitOffInput = Pick<BudgetSplitOff, "amount" | "categoryId" | "note">;

/** Edited fields of a split-off (a refund split-off keeps its amount and stays excluded). */
export type BudgetSplitOffPatch = Partial<Pick<BudgetSplitOff, "amount" | "categoryId" | "note" | "excluded">>;

/**
 * One money movement (GLOSSARY → Transaction). Amounts are positive integers in minor units; `type` gives the
 * direction. Stored encrypted inside its account's month document (`budget_months/{accountId}_{YYYY-MM}`).
 */
export type BudgetTransaction = {
  id: string;
  /** Derived from the month document on read, never stored in the payload. */
  accountId: string;
  /** `YYYY-MM-DD`; its month picks the month document. */
  date: string;
  type: BudgetCategoryType;
  amount: number;
  currency: string;
  /** `amount` in the main currency. */
  amountMain: number;
  /** `currency` → main currency rate used for `amountMain` (1 for the main currency). */
  rate: number;
  /** The day the rate was published (the closest earlier day for weekends and holidays). */
  rateDate: string;
  /** `amountMain` was typed by hand instead of computed from `rate`. */
  rateOverridden: boolean;
  payee: string;
  description: string;
  /** A category or subcategory id of the `type`'s tree; `null` (or an id no longer in the tree) reads as Uncategorized. */
  categoryId: string | null;
  confirmed: boolean;
  excluded: boolean;
  /** Absent or empty: not split. The sum of the amounts stays below `amount`. */
  splitOffs?: BudgetSplitOff[];
  /** A linked refund: the purchase and its refund split-off. A linked refund is always excluded. */
  refundOf?: BudgetLinkRef & { splitOffId: string };
  /** Imported only: the frozen dedup hash of its statement row (`computeImportHashes`), kept through every edit. */
  importHash?: string;
  /** Imported only: the name of the statement file it came from. */
  sourceFile?: string;
  /** The counterparty's bank account number (digits only), when the statement gives one. */
  counterpartyAccount?: string;
};

/** A new transaction; the API gives it its id. */
export type BudgetTransactionInput = Omit<BudgetTransaction, "id">;

/** Identifies a stored transaction (its month document and its id inside it). */
export type BudgetTransactionRef = Pick<BudgetTransaction, "id" | "accountId" | "date">;

/** Fields read from the statement file: never edited, so a re-import still recognizes an edited row. */
export type FrozenImportFields = "importHash" | "sourceFile" | "counterpartyAccount";

/** Changed only through the split-off and refund endpoints, which keep both sides of a link consistent. */
export type LinkFields = "splitOffs" | "refundOf";

/**
 * Edited fields of a stored transaction. A new `date` or `accountId` moves it to that month / account.
 * The frozen import fields and the split-off / refund fields are not editable here.
 */
export type BudgetTransactionPatch = Partial<Omit<BudgetTransaction, "id" | FrozenImportFields | LinkFields>>;

/** Links a refund (an income) to a purchase (an expense) or one of its split-offs. */
export type BudgetRefundLinkInput = {
  purchase: BudgetTransactionRef;
  /** Carve the refund out of this split-off instead of the purchase's rest. */
  splitOffId?: string;
  refund: BudgetTransactionRef;
  /** The refund split-off's amount, in the purchase's currency (converted when the currencies differ). */
  amount: number;
};

/** One edit of a bulk update: which transaction (where it is stored now) and what changes. */
export type BudgetTransactionUpdate = { ref: BudgetTransactionRef; patch: BudgetTransactionPatch };

export type CreateBudgetInput = {
  passphrase: string;
  /** The recovery key shown to the user (any formatting `parseRecoveryKey` accepts). */
  recoveryKey: string;
  mainCurrency: string;
  mainAccount: { name: string; currency: string };
  categories: BudgetCategoryTree;
};

/**
 * One calendar month's plan (GLOSSARY → Limit, Planned income). Amounts are integers in minor units of the main
 * currency, keyed by a category or subcategory id; a category and its subcategories each have their own or none.
 */
export type BudgetPlan = {
  month: BudgetMonth;
  /** Expense category / subcategory id → limit. */
  limits: Record<string, number>;
  /** Income category / subcategory id → planned income. */
  plannedIncome: Record<string, number>;
  /** Recurring transactions whose missing-limit banner was dismissed for this month (#182). */
  dismissedRecurring?: string[];
};

/** Sets (`amount`) or removes (`null`) one category's limit, or planned income for an income category. */
export type BudgetPlanAmountInput = {
  month: BudgetMonth;
  type: BudgetCategoryType;
  categoryId: string;
  amount: number | null;
};

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** How often a recurring transaction is due; `interval` repeats every N weeks / months / years. */
export type RepeatPattern =
  | { frequency: "weekly"; interval: number; weekdays: IsoWeekday[] }
  /** Days 29–31 fall on the last day of shorter months. */
  | { frequency: "monthly"; interval: number; day: number | "last" }
  /** `month` 1–12; 29 February falls on 28 February outside leap years. */
  | { frequency: "yearly"; interval: number; month: number; day: number };

export const REPEAT_FREQUENCIES = ["weekly", "monthly", "yearly"] as const;

export const REPEAT_END_TYPES = ["never", "until", "after"] as const;

/** How a rule ends, as the editor sets it. */
export type RepeatEndInput = { type: "never" } | { type: "until"; date: string } | { type: "after"; count: number };

/** A stored end: "after N times" keeps `count` for the editor and ends on `date`, the Nth occurrence's. */
export type RepeatEnd = Exclude<RepeatEndInput, { type: "after" }> | { type: "after"; count: number; date: string };

/** A repeat rule: occurrences are computed from `start` (`YYYY-MM-DD`), never stored. */
export type RepeatRule = { pattern: RepeatPattern; start: string; end: RepeatEnd };

/** A transaction matched to one occurrence. */
export type BudgetRecurringMatch = {
  transactionId: string;
  /** The matched transaction's date (its month document). */
  date: string;
  amount: number;
  amountMain: number;
  /** Linked by hand in the Planner: kept while its transaction exists, whatever automatic matching would pick. */
  manual?: true;
};

/**
 * What the user expects to pay or receive (GLOSSARY → Recurring transaction). Stored encrypted in its account's
 * `budget_recurring/{accountId}` document; only the matches are stored, keyed by the occurrence's due date.
 */
export type BudgetRecurring = {
  id: string;
  /** Derived from the document on read, never stored in the payload. */
  accountId: string;
  type: BudgetCategoryType;
  payee: string;
  categoryId: string | null;
  /** The amount of the transaction it was made from (the expected amount until an occurrence is paid). */
  amount: number;
  currency: string;
  amountMain: number;
  rule: RepeatRule;
  /** Due date (`YYYY-MM-DD`) → matched transaction. */
  occurrences: Record<string, BudgetRecurringMatch>;
  /** Due date → transactions unlinked by hand from that occurrence: automatic matching never picks them for it again. */
  unlinked?: Record<string, string[]>;
  /**
   * Excluded (GLOSSARY → Excluded transaction, #264): not counted in the Planner or the Summary; every transaction newly
   * matched to it is excluded, and excluded transactions still match it. Per member; absent when not excluded.
   */
  excluded?: true;
  createdAt: number;
};

/** Identifies a stored recurring transaction. */
export type BudgetRecurringRef = Pick<BudgetRecurring, "id" | "accountId">;

/** Planner → Link: an unpaid occurrence (its due date) and the transaction it is linked to by hand. */
export type BudgetOccurrenceLinkInput = {
  dueDate: string;
  transaction: Pick<BudgetTransaction, "id" | "date">;
};

/** Every recurring transaction (oldest first) and, per account id, its dismissed Recurring suggestion keys. */
export type BudgetRecurringData = {
  recurring: BudgetRecurring[];
  dismissedKeys: Record<string, string[]>;
  /** By recurring id, for those the viewer has no entry for yet: their source transaction's match (shared sync, #326). */
  sources: Record<string, BudgetRecurringMatch>;
};

/** The shared-account recurring sync (#326): its inputs come from the views' caches, so it adds no read of its own. */
export type BudgetRecurringSyncInput = {
  /** The viewer's recurring data as cached (`getBudgetRecurring`). */
  data: BudgetRecurringData;
  /** The accounts with more than one member: only their recurring transactions are synced. */
  sharedAccountIds: string[];
  /** Every transaction of the user's accounts dated in a month, through the shared per-month cache. */
  loadMonth: (month: BudgetMonth) => Promise<BudgetTransaction[]>;
};

/** `null` when nothing was written; else the months whose transactions it excluded (#264), to refetch. */
export type BudgetRecurringSyncResult = { months: BudgetMonth[] } | null;

/** Not recurring: a Recurring suggestion's grouping key and the account whose document stores it. */
export type BudgetRecurringDismissInput = { accountId: string; key: string };

/**
 * Import → Recurring?: a toggled row's Recurring suggestion to create in the import's write. Its group is `history`
 * (stored transactions) plus the imported inputs at `inputIndexes`; `rule` is the guessed one.
 */
export type BudgetImportRecurringInput = {
  rule: RepeatRuleInput;
  history: BudgetTransaction[];
  inputIndexes: number[];
};

/** A rule from the editor; the API sets its `start` (the transaction's date, or the day of an edit). */
export type RepeatRuleInput = { pattern: RepeatPattern; end: RepeatEndInput };

// ---------------------------------------------------------------------------
// Stored documents: readable envelope + `payload` (sealed: 12-byte IV ‖ AES-GCM ciphertext, see `budgetCrypto`)
// ---------------------------------------------------------------------------

/** `budget_keys/{uid}`. The user key wrapped twice; the passphrase is never stored. */
export type BudgetKeysDoc = {
  salt: Bytes;
  iterations: number;
  keyId: string;
  passphraseWrappedKey: Bytes;
  recoveryWrappedKey: Bytes;
  wrappedPrivateKey?: Bytes;
  createdAt: number;
  updatedAt: number;
};

/** `budget_public_keys/{uid}`: the raw P-256 public key of the budget identity (ADR 0003). */
export type BudgetPublicKeyDoc = {
  publicKey: Bytes;
  createdAt: number;
};

/** `budget_profiles/{uid}`. `payload`: `BudgetProfilePayload` (user key). */
export type BudgetProfileDoc = {
  mainCurrency: string;
  mainAccountId: string;
  payload: Bytes;
  createdAt: number;
  updatedAt: number;
};

export type BudgetProfilePayload = Pick<
  BudgetProfile,
  "fileAccountMappings" | "importTemplates" | "hiddenAccountIds" | "publicKeyPins"
>;

/** `budget_categories/{uid}`. `payload`: `BudgetCategoryTree` (user key). */
export type BudgetCategoriesDoc = {
  payload: Bytes;
  updatedAt: number;
};

/** `budget_rules/{uid}`. `payload`: `BudgetRulesPayload` (user key). */
export type BudgetRulesDoc = {
  payload: Bytes;
  updatedAt: number;
};

export type BudgetRulesPayload = {
  rules: BudgetRule[];
};

/** `budget_accounts/{accountId}`. `payload`: `BudgetAccountPayload` (account key, wrapped per member in `wrappedKeys`). */
export type BudgetAccountDoc = {
  memberIds: string[];
  /** The Account owner, one of `memberIds`. */
  ownerId: string;
  /** Members gone in a locked reset whose per-member entries are not stripped yet (shared accounts, ADR 0003). */
  departedMemberIds?: string[];
  defaultCurrency: string;
  wrappedKeys: Record<string, Bytes>;
  payload: Bytes;
  createdAt: number;
};

/** An account as it may still be stored: written before #277 it has `hidden` and no `ownerId` (migrated on read). */
export type StoredBudgetAccountDoc = Omit<BudgetAccountDoc, "ownerId"> & { ownerId?: string; hidden?: boolean };

export type BudgetAccountPayload = Pick<BudgetAccount, "name">;

/**
 * `budget_invitations/{accountId}_{inviteeId}`: an Account invitation (ADR 0003 §4). `wrappedAccountKey`: the account
 * key wrapped to the invitee's public key (`wrapForRecipient`); `payload`: `BudgetInvitationPayload` (account key).
 */
export type BudgetInvitationDoc = {
  accountId: string;
  inviterId: string;
  inviteeId: string;
  wrappedAccountKey: Bytes;
  ephemeralPublicKey: Bytes;
  payload: Bytes;
  createdAt: number;
};

/** What the invitee sees before accepting (invitees never read the account): the account as it was when invited. */
export type BudgetInvitationPayload = {
  name: string;
  defaultCurrency: string;
  /** The members' main currency (the inviter's): accepting is blocked when the invitee's differs. */
  mainCurrency: string;
  /** The members when invited, in join order. */
  memberIds: string[];
};

/** `budget_months/{accountId}_{YYYY-MM}`: one per account and month. `payload`: `BudgetMonthPayload` (account key). */
export type BudgetMonthDoc = {
  accountId: string;
  memberIds: string[];
  month: BudgetMonth;
  payload: Bytes;
};

/** A member's own categorization of a transaction (ADR 0003 §6). */
export type BudgetTransactionMemberEntry = Pick<BudgetTransaction, "categoryId" | "confirmed" | "excluded">;

export type BudgetSplitOffMemberEntry = Pick<BudgetSplitOff, "categoryId" | "excluded">;

/** Each member matches occurrences with their own categories, so the matches are per member too. */
export type BudgetRecurringMemberEntry = Pick<BudgetRecurring, "categoryId" | "occurrences" | "unlinked" | "excluded">;

/** Member uid → that member's entry; a member without one sees a guess of their own rules (`utils/memberEntries`). */
export type BudgetMemberEntries<E> = Partial<Record<string, E>>;

/**
 * An item as stored in an encrypted payload: the per-member fields `E` are kept per member in `members`, on every
 * account (a private one holds its only member's entry), so sharing or leaving an account never changes the shape.
 */
export type PerMember<T, E> = Omit<T, keyof E> & { members: BudgetMemberEntries<E> };

export type StoredBudgetSplitOff = PerMember<BudgetSplitOff, BudgetSplitOffMemberEntry>;

export type StoredBudgetTransaction = PerMember<
  Omit<BudgetTransaction, "accountId" | "splitOffs">,
  BudgetTransactionMemberEntry
> & { splitOffs?: StoredBudgetSplitOff[] };

export type StoredBudgetRecurring = PerMember<Omit<BudgetRecurring, "accountId">, BudgetRecurringMemberEntry>;

export type BudgetMonthPayload = {
  transactions: StoredBudgetTransaction[];
};

/**
 * `budget_recurring/{accountId}`: one per account with recurring transactions or dismissed Recurring suggestions.
 * `payload`: `BudgetRecurringPayload` (account key).
 */
export type BudgetRecurringDoc = {
  accountId: string;
  memberIds: string[];
  payload: Bytes;
};

export type BudgetRecurringPayload = {
  recurring: StoredBudgetRecurring[];
  /** Each member's grouping keys of the Recurring suggestions they marked Not recurring (#225, ADR 0003 §6). */
  memberDismissedKeys?: Record<string, string[]>;
};

/** `budget_plans/{uid}_{YYYY-MM}`: one per planned month. `payload`: `BudgetPlanPayload` (user key). */
export type BudgetPlanDoc = {
  ownerId: string;
  month: BudgetMonth;
  payload: Bytes;
  updatedAt: number;
};

export type BudgetPlanPayload = Pick<BudgetPlan, "limits" | "plannedIncome" | "dismissedRecurring">;
