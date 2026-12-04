import { Button } from "@flaner/ui-components";
import { Check, CircleCheck, CircleHelp, CircleX, Clock, Copy, Repeat, SkipForward, type LucideIcon } from "lucide-react";
import type { BudgetMonth } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { ImportResult } from "../../types";
import {
  importResultStepStyles as styles,
  importResultTileVariants,
  type ImportResultTileVariantsProps,
} from "./ImportResultStep.styles";

export type ImportResultStepProps = {
  result: ImportResult;
  onOpenMonth: (month: BudgetMonth) => void;
  onClose: () => void;
};

type SummaryItem = {
  key: string;
  icon: LucideIcon;
  tone: NonNullable<ImportResultTileVariantsProps["tone"]>;
  label: string;
  /** Shown under the label only when the count is not zero. */
  meta?: string;
  value: number;
  /** Left out of the summary when the count is zero. */
  hideWhenZero?: boolean;
};

/** Import wizard, Result step: what was imported and what was left out. */
export const ImportResultStep = ({ result, onOpenMonth, onClose }: ImportResultStepProps) => {
  const { t } = usePlanningTranslations();
  const { newestMonth, pending, errors } = result;
  const total = result.imported.reduce((sum, { count }) => sum + count, 0);
  const [firstError] = errors;

  const allItems: SummaryItem[] = [
    {
      key: "imported",
      icon: Check,
      tone: "success",
      label: t("budget.import.result.imported"),
      meta: result.imported
        // An account that got no new rows (all duplicates) is noise in the meta
        .filter(({ count }) => count > 0)
        .map(({ accountName, count }) => t("budget.import.result.importedAccount", { account: accountName, count }))
        .join(" · "),
      value: total,
    },
    {
      key: "recurring",
      icon: Repeat,
      tone: "info",
      label: t("budget.import.result.recurringAdded"),
      value: result.recurring,
      hideWhenZero: true,
    },
    {
      key: "skipped",
      icon: SkipForward,
      tone: "neutral",
      label: t("budget.import.result.skippedAccounts"),
      value: result.skipped,
      // Only a multi-account file can skip a bank account
      hideWhenZero: true,
    },
    {
      key: "duplicates",
      icon: Copy,
      tone: "neutral",
      label: t("budget.import.result.duplicates"),
      meta: t("budget.import.result.duplicatesMeta"),
      value: result.duplicates,
    },
    {
      key: "pending",
      icon: Clock,
      tone: "warning",
      label: t("budget.import.result.pending"),
      meta: [[...new Set(pending.filter(Boolean))].join(", "), t("budget.import.result.pendingMeta")]
        .filter(Boolean)
        .join(" · "),
      value: pending.length,
    },
    {
      key: "errors",
      icon: CircleX,
      tone: "danger",
      label: t("budget.import.result.errors"),
      meta:
        firstError &&
        t("budget.import.preview.errorRow", {
          row: firstError.rowNumber,
          reason: t(`budget.import.rowErrors.${firstError.reason}`),
        }),
      value: errors.length,
    },
    {
      key: "unconfirmed",
      icon: CircleHelp,
      tone: "info",
      label: t("budget.import.result.unconfirmed"),
      value: result.unconfirmed,
    },
  ];
  const items = allItems.filter(({ value, hideWhenZero }) => value > 0 || !hideWhenZero);

  return (
    <div className={styles.root}>
      <div className={styles.hero}>
        <CircleCheck aria-hidden="true" className={styles.heroIcon} />
        <p className={styles.heroTitle}>{t("budget.import.result.title", { count: total })}</p>
      </div>

      <ul className={styles.list} aria-label={t("budget.import.result.summary")}>
        {items.map(({ key, icon: Icon, tone, label, meta, value }) => (
          <li key={key} className={styles.item}>
            <span className={importResultTileVariants({ tone })}>
              <Icon aria-hidden="true" className={styles.icon} />
            </span>
            <span className={styles.text}>
              <span>{label}</span>
              {meta && value > 0 && <span className={styles.meta}>{meta}</span>}
            </span>
            <span className={styles.value}>{value}</span>
          </li>
        ))}
      </ul>

      <div className={styles.footer}>
        <Button variant="outline" onClick={onClose}>
          {t("budget.import.result.close")}
        </Button>
        {newestMonth && (
          <Button variant="brand" onClick={() => onOpenMonth(newestMonth)}>
            {t("budget.import.result.openMonth")}
          </Button>
        )}
      </div>
    </div>
  );
};
