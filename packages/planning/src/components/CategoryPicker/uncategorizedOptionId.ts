import type { BudgetCategoryType } from "../../api/budget";
import { UNCATEGORIZED_FILTER } from "../../utils/transactionFilters";

/** The option (`value`) of a type's Uncategorized, offered by `CategoryPicker` with `type="all"`. */
export const uncategorizedOptionId = (type: BudgetCategoryType) => `${type}:${UNCATEGORIZED_FILTER}`;
