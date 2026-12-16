import type { BudgetRule } from "../../../../../../api/budget";
import { maskAccountNumber } from "../../../../../../utils/categorizationRules";

/** The rule's counterparty in one line: an account rule's payee (else its masked number), or its payee keywords. */
export const labelOf = (rule: BudgetRule) =>
  rule.account ? rule.payee || maskAccountNumber(rule.account) : rule.payeeKeywords.join(", ");

const sameWords = (a: string[], b: string[]) => a.length === b.length && a.every((word, index) => word === b[index]);

/**
 * Rules are compared by what they hold, not by identity: an edited rule moves to the end of the stored list, so every
 * rule after it comes back as a new object (structural sharing compares arrays by index).
 */
export const sameRule = (a: BudgetRule, b: BudgetRule) =>
  a === b ||
  (a.type === b.type &&
    a.account === b.account &&
    a.payee === b.payee &&
    a.categoryId === b.categoryId &&
    sameWords(a.payeeKeywords, b.payeeKeywords) &&
    sameWords(a.descriptionKeywords, b.descriptionKeywords));
