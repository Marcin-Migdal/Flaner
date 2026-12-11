import { toast } from "@flaner/shared/utils";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@flaner/ui-components";
import { Download, Upload } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { BUDGET_CATEGORY_TYPES, type BudgetCategoryTree, type BudgetRule } from "../../../../api/budget";
import { useRestoreBudgetBackupMutation } from "../../../../hooks/api/mutation";
import { useGetBudgetCategoriesQuery, useGetBudgetRulesQuery } from "../../../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../../../hooks/useBudgetWriteErrorToast";
import { useIsOnline } from "../../../../hooks/useIsOnline";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { budgetBackupFileName, parseBudgetBackup, toBudgetBackup } from "../../../../utils/budgetBackup";
import { budgetBackupActionsStyles as styles } from "./BudgetBackupActions.styles";

type Backup = { categories: BudgetCategoryTree; rules: BudgetRule[] };

const categoryCount = (tree: BudgetCategoryTree) =>
  BUDGET_CATEGORY_TYPES.flatMap((type) => tree[type]).reduce((sum, main) => sum + 1 + main.subcategories.length, 0);

/**
 * Settings → Security → Categories and rules backup: Export downloads the category tree and the rules as a JSON file;
 * Import reads one and, after a confirmation, replaces both (`utils/budgetBackup`).
 */
export const BudgetBackupActions = () => {
  const { t } = usePlanningTranslations();
  const isOnline = useIsOnline();
  const showWriteError = useBudgetWriteErrorToast();
  const categories = useGetBudgetCategoriesQuery();
  const rules = useGetBudgetRulesQuery();
  const { mutateAsync: restore, isPending } = useRestoreBudgetBackupMutation();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Backup | null>(null);

  const exportBackup = () => {
    if (!categories.data) return;
    const json = JSON.stringify(toBudgetBackup(categories.data, rules.data ?? []), null, 2);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = budgetBackupFileName();
    link.click();
    URL.revokeObjectURL(url);
  };

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // The same file can be picked again after a cancel
    event.target.value = "";
    if (!file) return;
    const backup = parseBudgetBackup(await file.text());
    if (backup) setPending(backup);
    else toast.failure(t("budget.security.backup.invalid"));
  };

  const confirm = async (backup: Backup) => {
    try {
      await restore(backup);
      setPending(null);
      toast.success(t("budget.security.backup.restored"));
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, { retry: () => void confirm(backup), fallbackKey: "toasts.budget.saveError" });
      }
    }
  };

  return (
    <>
      <span className={styles.actions}>
        <Button variant="outline" onClick={exportBackup} disabled={!categories.data || rules.isPending}>
          <Download aria-hidden="true" />
          {t("budget.security.backup.export")}
        </Button>
        <Button variant="outline" onClick={() => fileInput.current?.click()} disabled={!isOnline}>
          <Upload aria-hidden="true" />
          {t("budget.security.backup.import")}
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          tabIndex={-1}
          className={styles.fileInput}
          aria-label={t("budget.security.backup.file")}
          onChange={(event) => void readFile(event)}
        />
      </span>
      <Dialog open={pending !== null} onOpenChange={(open) => !open && !isPending && setPending(null)}>
        <DialogContent showCloseButton={!isPending}>
          <DialogHeader>
            <DialogTitle>{t("budget.security.backup.confirmTitle")}</DialogTitle>
            <DialogDescription>
              {pending &&
                t("budget.security.backup.confirmDescription", {
                  categories: categoryCount(pending.categories),
                  rules: pending.rules.length,
                })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPending(null)} disabled={isPending}>
              {t("budget.actions.cancel")}
            </Button>
            <Button
              type="button"
              variant="brand"
              isBusy={isPending}
              disabled={!isOnline}
              onClick={() => pending && void confirm(pending)}
            >
              {t("budget.security.backup.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
