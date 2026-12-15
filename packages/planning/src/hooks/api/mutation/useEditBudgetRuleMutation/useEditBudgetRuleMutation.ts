import { useQueryClient, type UseMutationOptions } from "@tanstack/react-query";
import { useUserMutation } from "@flaner/shared/hooks";
import { editBudgetRule, type BudgetRule, type BudgetRuleChanges } from "../../../../api/budget";
import { useUnlockedBudget } from "../../../../context/BudgetContext";
import { editRule } from "../../../../utils/categorizationRules";
import { budgetInvalidation, budgetKeys } from "../../queryKeys";

export type EditBudgetRuleInput = { ruleId: string; changes: BudgetRuleChanges };

/**
 * Settings → Rules: changes a rule's category, keywords or turns its account number off. Shown at once: an edit changes
 * the rule's id, which the next edit of the same rule needs. Edits are saved one after another for the same reason.
 * Errors are left to the caller.
 */
export const useEditBudgetRuleMutation = (
  options?: UseMutationOptions<BudgetRule[], Error, EditBudgetRuleInput>,
) => {
  const budget = useUnlockedBudget();
  const queryClient = useQueryClient();
  const queryKey = budgetKeys.rules(budget.uid);

  return useUserMutation<BudgetRule[], EditBudgetRuleInput>(
    {
      mutationKey: ["editBudgetRule"],
      mutationFn: ({ ruleId, changes }) => editBudgetRule(budget, ruleId, changes),
      // A refetch between queued edits would bring the rules back from before the later ones
      invalidates: (user) =>
        queryClient.isMutating({ mutationKey: ["editBudgetRule"] }) > 1 ? [] : budgetInvalidation.rulesChanged(user),
      meta: { skipErrorToast: true },
    },
    // Fails at once offline instead of waiting paused for the connection
    {
      networkMode: "always",
      scope: { id: "editBudgetRule" },
      onMutate: async ({ ruleId, changes }) => {
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<BudgetRule[]>(queryKey, (rules) => rules && editRule(rules, ruleId, changes));
      },
      onError: () => queryClient.invalidateQueries({ queryKey }),
      ...options,
    },
  );
};
