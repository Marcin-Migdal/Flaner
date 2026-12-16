import { Badge } from "@flaner/ui-components";
import { LoaderCircle } from "lucide-react";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import type { OccurrenceStatus } from "../../utils/recurringTransactions";
import { recurringStatusBadgeStyles as styles } from "./RecurringStatusBadge.styles";

const STATUS_BADGES: Record<OccurrenceStatus, "success" | "info" | "warning"> = {
  paid: "success",
  upcoming: "info",
  overdue: "warning",
};

export type RecurringStatusBadgeProps = {
  status: OccurrenceStatus;
  /** Replaces the status's own label (e.g. Received for paid income). */
  label?: string;
  /** The recurring sync (#326) may still change the status: a spinner instead. */
  pending?: boolean;
};

/** A recurring occurrence's Paid / Upcoming / Overdue badge, or a spinner while the shared-account sync runs. */
export const RecurringStatusBadge = ({ status, label, pending }: RecurringStatusBadgeProps) => {
  const { t } = usePlanningTranslations();

  if (pending) {
    return <LoaderCircle role="img" aria-label={t("budget.recurring.status.pending")} className={styles.spinner} />;
  }
  return (
    <Badge variant={STATUS_BADGES[status]} size="sm">
      {label ?? t(`budget.recurring.status.${status}`)}
    </Badge>
  );
};
