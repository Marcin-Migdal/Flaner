import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormTextField,
} from "@flaner/ui-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { lockBudget, useBudgetSession } from "../../context/BudgetContext";
import { useResetBudgetMutation } from "../../hooks/api/mutation";
import { useGetBudgetSharedAccountCountQuery, useGetBudgetAccountsQuery } from "../../hooks/api/query";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { getBudgetResetSchema, type BudgetResetFormData } from "../../utils/schemas";
import { resetBudgetDialogStyles as styles } from "./ResetBudgetDialog.styles";

export type ResetBudgetDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Unlocked only: the shared accounts the reset leaves instead of deleting (ADR 0003 §8). */
const SharedAccountsLeft = () => {
  const { t } = usePlanningTranslations();
  const { data: accounts = [] } = useGetBudgetAccountsQuery();
  const shared = accounts.filter((account) => account.shared);
  if (shared.length === 0) return null;

  return (
    <div className={styles.shared}>
      <p>{t("budget.security.reset.sharedAccountsLeft")}</p>
      <ul className={styles.sharedList}>
        {shared.map(({ id, name }) => (
          <li key={id}>{name}</li>
        ))}
      </ul>
    </div>
  );
};

/** Locked: only how many shared accounts the reset leaves (their names are encrypted). */
const SharedAccountsLeftCount = () => {
  const { t } = usePlanningTranslations();
  const { data: count = 0 } = useGetBudgetSharedAccountCountQuery();
  if (count === 0) return null;

  return <p className={styles.shared}>{t("budget.security.reset.sharedAccountsLeftCount", { count })}</p>;
};

/**
 * Reset budget: the user types RESET / RESETUJ (the page's language, case-sensitive); every budget document goes
 * (while unlocked, shared accounts are left instead) and the Budget shows onboarding.
 */
export const ResetBudgetDialog = ({ open, onOpenChange }: ResetBudgetDialogProps) => {
  const { t } = usePlanningTranslations();
  const { budget } = useBudgetSession();
  const { mutateAsync: resetBudget, isPending } = useResetBudgetMutation();
  const confirmationWord = t("budget.security.reset.confirmationWord");

  const methods = useForm<BudgetResetFormData>({
    resolver: zodResolver(getBudgetResetSchema(t, confirmationWord)),
    defaultValues: { confirmation: "" },
  });

  useEffect(() => {
    if (open) methods.reset({ confirmation: "" });
  }, [open, methods]);

  const submit = async () => {
    try {
      await resetBudget(budget);
      onOpenChange(false);
      // Every open tab drops the deleted budget's key and data
      await lockBudget();
    } catch {
      // Handled by the mutation's global error toast
    }
  };

  return (
    <Dialog open={open} onOpenChange={isPending ? undefined : onOpenChange}>
      <DialogContent showCloseButton={!isPending}>
        <DialogHeader>
          <DialogTitle>{t("budget.security.reset.dialogTitle")}</DialogTitle>
          <DialogDescription>{t("budget.security.reset.dialogDescription")}</DialogDescription>
        </DialogHeader>
        {budget ? <SharedAccountsLeft /> : <SharedAccountsLeftCount />}
        <FormProvider {...methods}>
          <form onSubmit={methods.handleSubmit(submit)} noValidate className={styles.form}>
            <FormTextField<BudgetResetFormData>
              name="confirmation"
              autoComplete="off"
              label={t("budget.security.reset.confirmationLabel", { word: confirmationWord })}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
                {t("budget.actions.cancel")}
              </Button>
              <Button type="submit" variant="destructive" isBusy={isPending}>
                {t("budget.security.reset.submit")}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
};
