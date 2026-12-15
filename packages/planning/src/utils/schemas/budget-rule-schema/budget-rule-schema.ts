import * as z from "zod";

/** Edit a categorization rule; the keyword lists hold normalized, non-empty keywords (`KeywordListField`). */
export const getBudgetRuleSchema = (t: (key: string) => string) =>
  z
    .object({
      categoryId: z.string(),
      /** Only a rule learned from an account number can have it on. */
      matchByAccount: z.boolean(),
      payeeKeywords: z.array(z.string()),
      descriptionKeywords: z.array(z.string()),
    })
    .refine(({ matchByAccount, payeeKeywords }) => matchByAccount || payeeKeywords.length > 0, {
      message: t("budget.validation.ruleCounterpartyRequired"),
      path: ["payeeKeywords"],
    });

export type BudgetRuleFormData = z.infer<ReturnType<typeof getBudgetRuleSchema>>;
