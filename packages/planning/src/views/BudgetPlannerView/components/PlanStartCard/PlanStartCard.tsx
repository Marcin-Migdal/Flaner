import { useMoneyFormatter } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import { Button, Card, EmptyState } from "@flaner/ui-components";
import { CalendarPlus, Copy, PiggyBank, Plus, Repeat } from "lucide-react";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import {
  BUDGET_CATEGORY_COLOR_CLASSES,
  BUDGET_CATEGORY_ICON_COMPONENTS,
  categoryIconOf,
} from "../../../../utils/budgetCategoryIcons";
import type { PrefillLimit } from "../../../../utils/plannerRecurring";
import { planStartCardStyles as styles } from "./PlanStartCard.styles";

export type PlanStartCardProps = {
  /** This month's label (e.g. "December 2026"). */
  monthLabel: string;
  mainCurrency: string;
  /** The last planned month before this one with the limits recurring adds on top of its copy; `null`: none. */
  copy: { monthLabel: string; prefill: PrefillLimit[] } | null;
  /** The limits recurring adds to an empty plan. */
  emptyPrefill: PrefillLimit[];
  onCopy: () => void;
  onStartEmpty: () => void;
  isBusy?: boolean;
  disabled?: boolean;
};

/**
 * An empty month: Copy from <last planned month> or Start empty (the first month ever: Start planning), and below the
 * limits recurring transactions fill in on each start. Nothing is planned until the user picks one.
 */
export const PlanStartCard = ({
  monthLabel,
  mainCurrency,
  copy,
  emptyPrefill,
  onCopy,
  onStartEmpty,
  isBusy,
  disabled,
}: PlanStartCardProps) => {
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const title = copy ? t("budget.planner.start.title", { month: monthLabel }) : t("budget.planner.start.firstTitle");
  const actionDisabled = disabled || isBusy;

  // With a month to copy, each start lists what recurring fills in; the first month has one way to start
  const groups = copy
    ? [
        { label: t("budget.planner.start.copyGroup", { month: copy.monthLabel }), prefill: copy.prefill },
        { label: t("budget.planner.start.emptyGroup"), prefill: emptyPrefill },
      ]
    : [{ label: null, prefill: emptyPrefill }];

  return (
    <section className={styles.root} aria-label={title}>
      <EmptyState
        variant="card"
        icon={copy ? <CalendarPlus aria-hidden="true" /> : <PiggyBank aria-hidden="true" />}
        title={title}
        description={t(copy ? "budget.planner.start.description" : "budget.planner.start.firstDescription", {
          month: copy?.monthLabel,
        })}
        action={
          <div className={styles.actions}>
            {copy ? (
              <>
                <Button variant="brand" size="lg" disabled={actionDisabled} onClick={onCopy}>
                  <Copy aria-hidden="true" />
                  {t("budget.planner.start.copy", { month: copy.monthLabel })}
                </Button>
                <Button variant="outline" size="lg" disabled={actionDisabled} onClick={onStartEmpty}>
                  {t("budget.planner.start.empty")}
                </Button>
              </>
            ) : (
              <Button variant="brand" size="lg" disabled={actionDisabled} onClick={onStartEmpty}>
                <Plus aria-hidden="true" />
                {t("budget.planner.start.first")}
              </Button>
            )}
          </div>
        }
      />
      {groups.some(({ prefill }) => prefill.length > 0) && (
        <Card variant="subtle" padding="sm">
          <h3 className={styles.prefillTitle}>
            <Repeat aria-hidden="true" />
            {t("budget.planner.start.prefillTitle")}
          </h3>
          <div className={cn(styles.groups, copy && styles.groupsTwo)}>
            {groups.map(({ label, prefill }) => (
              <div key={label ?? "first"} className={styles.group}>
                {label && <span className={styles.groupLabel}>{label}</span>}
                {prefill.length === 0 ? (
                  <p className={styles.none}>{t("budget.planner.start.addsNone")}</p>
                ) : (
                  <ul className={styles.list}>
                    {prefill.map(({ categoryId, category, subcategory, amount }) => {
                      const Icon = BUDGET_CATEGORY_ICON_COMPONENTS[categoryIconOf(category, subcategory)];
                      return (
                        <li key={categoryId} className={styles.item}>
                          <span className={cn(styles.tile, BUDGET_CATEGORY_COLOR_CLASSES[category.color])}>
                            <Icon aria-hidden="true" />
                          </span>
                          <span className={styles.name}>
                            {subcategory
                              ? t("budget.planner.categoryPath", { category: category.name, subcategory: subcategory.name })
                              : category.name}
                          </span>
                          <span className={styles.amount}>{format(amount, mainCurrency)}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </section>
  );
};
