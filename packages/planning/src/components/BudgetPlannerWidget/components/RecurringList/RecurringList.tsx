import { cn } from "@flaner/shared/utils";
import { OverflowTooltip } from "@flaner/ui-components";
import { parseISO } from "date-fns";
import { useId } from "react";
import { Link } from "react-router";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { RecurringMonthOccurrence } from "../../../../utils/budgetSummary";
import { signedAmount } from "../../../../utils/monthLedger";
import { BudgetAmount, BudgetAmountGroup } from "../../../BudgetAmounts";
import { useIsWide } from "../../../CalendarWidget/useIsWide";
import { RecurringStatusBadge } from "../../../RecurringStatusBadge";

import { recurringHeadingVariants, recurringListStyles as styles, recurringSectionVariants } from "./RecurringList.styles";

/** In rem: from here a row fits on one line */
const WIDE_FROM = 17;

const RECURRING_TAB = { pathname: "/planning/budget/transactions", hash: "recurring" };

type RecurringRowProps = { upcoming: RecurringMonthOccurrence; currency: string; isWide: boolean };

/** An unpaid recurring expense: when it is due and the amount expected; leads to the Recurring tab. */
const RecurringRow = ({ upcoming: { recurring, dueDate, status, amountMain }, currency, isWide }: RecurringRowProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { payee } = recurring;
  const isOverdue = status === "overdue";
  const date = new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "short" }).format(parseISO(dueDate));
  const amount = <BudgetAmount value={signedAmount("expense", amountMain)} currency={currency} />;

  if (!isWide) {
    return (
      <Link to={RECURRING_TAB} className={cn(styles.row, styles.narrowRow)}>
        <OverflowTooltip content={payee}>
          <span className={styles.narrowName}>{payee}</span>
        </OverflowTooltip>
        <span className={styles.narrowLine}>
          <span data-fit="label" className={cn(styles.narrowStatus, isOverdue && styles.overdue)}>
            {isOverdue ? t("budget.recurring.status.overdue") : date}
          </span>
          {amount}
        </span>
      </Link>
    );
  }
  return (
    <Link to={RECURRING_TAB} className={styles.row}>
      <span className={styles.date}>{date}</span>
      <OverflowTooltip content={payee}>
        <span className={styles.name}>{payee}</span>
      </OverflowTooltip>
      {isOverdue && <RecurringStatusBadge status={status} />}
      {amount}
    </Link>
  );
};

export type RecurringListProps = {
  upcoming: RecurringMonthOccurrence[];
  currency: string;
  /** Beside the limits instead of under them */
  isColumn: boolean;
};

/** The recurring expenses still to be paid this month. */
export const RecurringList = ({ upcoming, currency, isColumn }: RecurringListProps) => {
  const { t } = usePlanningTranslations();
  const headingId = useId();
  const { ref, isWide } = useIsWide(WIDE_FROM);

  return (
    <div ref={ref} className={recurringSectionVariants({ isColumn })}>
      <h3 id={headingId} className={recurringHeadingVariants({ isColumn })}>
        {t("budgetPlannerWidget.upcoming")}
      </h3>
      {/* The key: other contents of the rows are measured anew */}
      <BudgetAmountGroup key={String(isWide)} amounts={upcoming.map(({ amountMain }) => amountMain)}>
        <ul aria-labelledby={headingId} className={styles.list}>
          {upcoming.map((item) => (
            <li key={`${item.recurring.accountId}-${item.recurring.id}-${item.dueDate}`} className={styles.item}>
              <RecurringRow upcoming={item} currency={currency} isWide={isWide} />
            </li>
          ))}
        </ul>
      </BudgetAmountGroup>
    </div>
  );
};
