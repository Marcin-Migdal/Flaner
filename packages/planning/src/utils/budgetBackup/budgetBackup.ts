import * as z from "zod";
import {
  BUDGET_CATEGORY_ICONS,
  BUDGET_CATEGORY_TYPES,
  CHART_COLOR_INDEXES,
  type BudgetCategoryTree,
  type BudgetRule,
} from "../../api/budget";

/**
 * Settings → Security → Categories and rules backup: the user's category tree and categorization rules as a JSON file,
 * to set them up again after a reset. Plain text on purpose (the user's own copy): it holds payee names and account
 * numbers, which the Settings row says.
 */

export const BUDGET_BACKUP_FORMAT = "flaner-budget-categories-rules";
const BUDGET_BACKUP_VERSION = 1;

export type BudgetBackup = {
  format: typeof BUDGET_BACKUP_FORMAT;
  version: typeof BUDGET_BACKUP_VERSION;
  /** ISO time of the export. */
  exportedAt: string;
  categories: BudgetCategoryTree;
  rules: BudgetRule[];
};

export const toBudgetBackup = (categories: BudgetCategoryTree, rules: BudgetRule[], now = new Date()): BudgetBackup => ({
  format: BUDGET_BACKUP_FORMAT,
  version: BUDGET_BACKUP_VERSION,
  exportedAt: now.toISOString(),
  categories,
  rules,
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
const backupSchema = z.object({
  format: z.literal(BUDGET_BACKUP_FORMAT),
  version: z.literal(BUDGET_BACKUP_VERSION),
  categories: z.object({ expense: z.array(category), income: z.array(category) }),
  rules: z.array(
    z.object({
      kind: z.enum(["accountNumber", "keyword"]),
      key: z.string().min(1),
      type: z.enum(BUDGET_CATEGORY_TYPES),
      categoryId: id,
      payee: z.string().optional(),
    }),
  ),
});

/**
 * Reads a backup file's text: its categories and rules, or `null` when it is not one (another file, a broken or
 * edited one, a later format). Rules pointing at a category the file's tree does not have are dropped, so nothing
 * restored refers to a missing category; category ids must be unique.
 */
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

export const parseBudgetBackup = (text: string): { categories: BudgetCategoryTree; rules: BudgetRule[] } | null => {
  const parsed = backupFileSchema.safeParse(text);
  if (!parsed.success) return null;
  const { categories, rules } = parsed.data;

  const idsOf = (type: (typeof BUDGET_CATEGORY_TYPES)[number]) =>
    categories[type].flatMap((main) => [main.id, ...main.subcategories.map((sub) => sub.id)]);
  const allIds = BUDGET_CATEGORY_TYPES.flatMap(idsOf);
  if (new Set(allIds).size !== allIds.length) return null;

  const known = new Map(BUDGET_CATEGORY_TYPES.map((type) => [type, new Set(idsOf(type))]));
  return { categories, rules: rules.filter((rule) => known.get(rule.type)?.has(rule.categoryId)) };
};
