import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { unlockWithPassphrase, type LockedBudget, type UnlockedBudget } from "../../api/budget";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { getBudgetUnlockSchema, type BudgetUnlockFormData } from "../../utils/schemas";

/** The unlock form's state and submit, for the Budget's unlock screen and the dialog on Start. */
export const usePassphraseUnlock = (
  locked: LockedBudget,
  onUnlock: (budget: UnlockedBudget, remember: boolean) => Promise<void>,
) => {
  const { t } = usePlanningTranslations();
  const methods = useForm<BudgetUnlockFormData>({
    resolver: zodResolver(getBudgetUnlockSchema(t)),
    defaultValues: { passphrase: "", remember: false },
  });

  // Local crypto only (no Firestore write), so no mutation: a wrong passphrase is a field error, not a toast
  const submit = async ({ passphrase, remember }: BudgetUnlockFormData) => {
    let budget: UnlockedBudget;
    try {
      budget = await unlockWithPassphrase(locked, passphrase);
    } catch {
      methods.setError("passphrase", { message: t("errors.budget.wrongPassphrase") });
      return;
    }
    await onUnlock(budget, remember);
  };

  return { methods, onSubmit: methods.handleSubmit(submit) };
};
