import { toast } from "@flaner/shared/utils";
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@flaner/ui-components";
import { Download, Upload } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { BUDGET_CATEGORY_TYPES, type BudgetCategoryTree } from "../../../../api/budget";
import { useRestoreBudgetBackupMutation } from "../../../../hooks/api/mutation";
import { useGetBudgetCategoriesQuery, useGetBudgetRulesQuery } from "../../../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../../../hooks/useBudgetWriteErrorToast";
import { useIsOnline } from "../../../../hooks/useIsOnline";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import {
  budgetBackupFileName,
  parseBudgetBackup,
  toBudgetBackup,
  type BudgetBackupContent,
} from "../../../../utils/budgetBackup";
import { budgetBackupActionsStyles as styles } from "./BudgetBackupActions.styles";

const categoryCount = (tree: BudgetCategoryTree) =>
  BUDGET_CATEGORY_TYPES.flatMap((type) => tree[type]).reduce((sum, main) => sum + 1 + main.subcategories.length, 0);

/**
 * Settings → Security → Categories and rules backup: Export asks what to save (categories, rules, or both: at least
 * one) and downloads it as a JSON file; Import reads one and, after a confirmation naming what it holds, replaces
 * that (`utils/budgetBackup`).
 */
export const BudgetBackupActions = () => {
  const { t } = usePlanningTranslations();
  const isOnline = useIsOnline();
  const showWriteError = useBudgetWriteErrorToast();
  const categories = useGetBudgetCategoriesQuery();
  const rules = useGetBudgetRulesQuery();
  const { mutateAsync: restore, isPending } = useRestoreBudgetBackupMutation();
  const fileInput = useRef<HTMLInputElement>(null);
  const [isExportOpen, setIsExportOpen] = useState(false);
  // Both by default; the export needs at least one
  const [include, setInclude] = useState({ categories: true, rules: true });
  const [pending, setPending] = useState<BudgetBackupContent | null>(null);

  const exportBackup = () => {
    if (!categories.data) return;
    const content: BudgetBackupContent = {
      ...(include.categories && { categories: categories.data }),
      ...(include.rules && { rules: rules.data ?? [] }),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(toBudgetBackup(content), null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = budgetBackupFileName();
    link.click();
    URL.revokeObjectURL(url);
    setIsExportOpen(false);
  };

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // The same file can be picked again after a cancel
    event.target.value = "";
    if (!file) return;
    const backup = parseBudgetBackup(await file.text(), categories.data ?? null);
    if (backup) setPending(backup);
    else toast.failure(t("budget.security.backup.invalid"));
  };

  const confirm = async (backup: BudgetBackupContent) => {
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

  // What the confirmation says the file replaces: its categories, its rules, or both
  const describePending = ({ categories: tree, rules: list }: BudgetBackupContent) =>
    [
      tree && t("budget.security.backup.holdsCategories", { count: categoryCount(tree) }),
      list && t("budget.security.backup.holdsRules", { count: list.length }),
    ]
      .filter(Boolean)
      .join(", ");

  return (
    <>
      <span className={styles.actions}>
        <Button variant="outline" onClick={() => setIsExportOpen(true)} disabled={!categories.data || rules.isPending}>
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

      <Dialog open={isExportOpen} onOpenChange={setIsExportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("budget.security.backup.exportTitle")}</DialogTitle>
            <DialogDescription>{t("budget.security.backup.exportDescription")}</DialogDescription>
          </DialogHeader>
          <div className={styles.choices}>
            <Checkbox
              label={t("budget.security.backup.categories")}
              checked={include.categories}
              onCheckedChange={(checked) => setInclude((current) => ({ ...current, categories: checked === true }))}
            />
            <Checkbox
              label={t("budget.security.backup.rules")}
              checked={include.rules}
              onCheckedChange={(checked) => setInclude((current) => ({ ...current, rules: checked === true }))}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsExportOpen(false)}>
              {t("budget.actions.cancel")}
            </Button>
            <Button type="button" variant="brand" onClick={exportBackup} disabled={!include.categories && !include.rules}>
              <Download aria-hidden="true" />
              {t("budget.security.backup.export")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={pending !== null} onOpenChange={(open) => !open && !isPending && setPending(null)}>
        <DialogContent showCloseButton={!isPending}>
          <DialogHeader>
            <DialogTitle>{t("budget.security.backup.confirmTitle")}</DialogTitle>
            <DialogDescription>
              {pending && t("budget.security.backup.confirmDescription", { contents: describePending(pending) })}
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
