import * as z from "zod";
import {
  BUDGET_CATEGORY_ICONS,
  BUDGET_CATEGORY_TYPES,
  CHART_COLOR_INDEXES,
  type BudgetCategoryTree,
  type BudgetCategoryType,
  type BudgetRule,
} from "../../api/budget";

/**
 * Settings → Security → Categories and rules backup: the user's category tree and / or categorization rules as a JSON
 * file, to set them up again after a reset. Plain text on purpose (the user's own copy): it holds payee names and
 * account numbers, which the Settings row says.
 */

export const BUDGET_BACKUP_FORMAT = "flaner-budget-categories-rules";
const BUDGET_BACKUP_VERSION = 2;

/** What a backup holds: the category tree, the rules, or both (the user picks when exporting). */
export type BudgetBackupContent = { categories?: BudgetCategoryTree; rules?: BudgetRule[] };

export type BudgetBackup = BudgetBackupContent & {
  format: typeof BUDGET_BACKUP_FORMAT;
  version: typeof BUDGET_BACKUP_VERSION;
  /** ISO time of the export. */
  exportedAt: string;
};

export const toBudgetBackup = (content: BudgetBackupContent, now = new Date()): BudgetBackup => ({
  format: BUDGET_BACKUP_FORMAT,
  version: BUDGET_BACKUP_VERSION,
  exportedAt: now.toISOString(),
  ...content,
});

/** `flaner-budget-categories-rules-YYYY-MM-DD.json`, the export's local date. */
export const budgetBackupFileName = (now = new Date()) => {
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
  return `${BUDGET_BACKUP_FORMAT}-${day}.json`;
};

const id = z.string().min(1);
const category = z.object({
  id,
  name: z.string().min(1),
  icon: z.enum(BUDGET_CATEGORY_ICONS),
  color: z.literal(CHART_COLOR_INDEXES),
  subcategories: z.array(z.object({ id, name: z.string().min(1), icon: z.enum(BUDGET_CATEGORY_ICONS).optional() })),
});
const categoriesSchema = z.object({ expense: z.array(category), income: z.array(category) }).optional();
const keywords = z.array(z.string().min(1));
const rule = z
  .object({
    type: z.enum(BUDGET_CATEGORY_TYPES),
    account: z.string().min(1).optional(),
    payeeKeywords: keywords,
    descriptionKeywords: keywords,
    categoryId: id,
    payee: z.string().optional(),
  })
  // The counterparty: an account number or payee keywords, never both
  .refine(({ account, payeeKeywords }) => (account ? payeeKeywords.length === 0 : payeeKeywords.length > 0));
// Version 1 (rules as `kind` + `key`, before #349): its categories only, its rules are not read
const backupSchema = z.discriminatedUnion("version", [
  z.object({ format: z.literal(BUDGET_BACKUP_FORMAT), version: z.literal(1), categories: categoriesSchema }),
  z.object({
    format: z.literal(BUDGET_BACKUP_FORMAT),
    version: z.literal(BUDGET_BACKUP_VERSION),
    categories: categoriesSchema,
    rules: z.array(rule).optional(),
  }),
]);

const backupFileSchema = z
  .string()
  .transform((text, context) => {
    try {
      return JSON.parse(text);
    } catch {
      context.addIssue({ code: "custom", message: "Not JSON" });
      return z.NEVER;
    }
  })
  .pipe(backupSchema);

const idsOf = (tree: BudgetCategoryTree, type: BudgetCategoryType) =>
  tree[type].flatMap((main) => [main.id, ...main.subcategories.map((sub) => sub.id)]);

/**
 * Reads a backup file's text: what it holds (categories, rules or both), or `null` when it is not a backup (another
 * file, a broken or edited one, a later format, or one holding neither). A version 1 file gives its categories only. Category ids must be unique. Rules pointing
 * at a category missing from the tree they will live with — the file's, else `currentTree` (a rules-only file) — are
 * dropped, so nothing restored refers to a missing category.
 */
export const parseBudgetBackup = (text: string, currentTree: BudgetCategoryTree | null = null): BudgetBackupContent | null => {
  const parsed = backupFileSchema.safeParse(text);
  if (!parsed.success) return null;
  const { categories } = parsed.data;
  const rules = parsed.data.version === BUDGET_BACKUP_VERSION ? parsed.data.rules : undefined;
  if (!categories && !rules) return null;

  if (categories) {
    const allIds = BUDGET_CATEGORY_TYPES.flatMap((type) => idsOf(categories, type));
    if (new Set(allIds).size !== allIds.length) return null;
  }
  if (!rules) return { categories };

  const tree = categories ?? currentTree;
  const known = new Map(BUDGET_CATEGORY_TYPES.map((type) => [type, new Set(tree ? idsOf(tree, type) : [])]));
  return { ...(categories && { categories }), rules: rules.filter((rule) => known.get(rule.type)?.has(rule.categoryId)) };
};
