import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@flaner/ui-components";
import { FormProvider } from "react-hook-form";
import { Link } from "react-router";
import type { LockedBudget, UnlockedBudget } from "../../api/budget";
import { useFinishBudgetUnlock } from "../../hooks/useFinishBudgetUnlock";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { PassphraseUnlockFields, usePassphraseUnlock } from "../PassphraseUnlockFields";
import { budgetUnlockDialogStyles as styles } from "./BudgetUnlockDialog.styles";

export type BudgetUnlockDialogProps = {
  locked: LockedBudget;
  onUnlock: (budget: UnlockedBudget) => void;
  onClose: () => void;
  /** Puts the focus back where the dialog was opened from */
  onCloseAutoFocus: () => void;
};

/**
 * Unlocks the Budget with the passphrase outside its own pages (Start). Open while mounted: closing unmounts it at once,
 * which also cancels a passphrase still being checked. A forgotten passphrase is dealt with on the Budget's unlock screen.
 */
export const BudgetUnlockDialog = ({ locked, onUnlock, onClose, onCloseAutoFocus }: BudgetUnlockDialogProps) => {
  const { t } = usePlanningTranslations();
  const { methods, onSubmit } = usePassphraseUnlock(locked, useFinishBudgetUnlock(onUnlock));

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <FormProvider {...methods}>
          <form onSubmit={onSubmit} noValidate className={styles.form}>
            <DialogHeader>
              <DialogTitle>{t("budget.unlock.title")}</DialogTitle>
            </DialogHeader>
            <DialogDescription>{t("budget.unlock.description")}</DialogDescription>
            <div className={styles.fields}>
              <PassphraseUnlockFields />
              <Link to="/planning/budget/summary" className={styles.forgot}>
                {t("budgetWidget.forgotPassphrase")}
              </Link>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t("budget.actions.cancel")}
              </Button>
              <Button type="submit" isBusy={methods.formState.isSubmitting}>
                {t("budget.unlock.submit")}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
};
