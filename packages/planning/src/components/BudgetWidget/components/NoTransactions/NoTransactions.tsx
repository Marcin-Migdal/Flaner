import { cn } from "@flaner/shared/utils";
import { buttonVariants, EmptyState } from "@flaner/ui-components";
import { Receipt } from "lucide-react";
import { Link } from "react-router";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";

/** A Budget widget in a month without any transaction. */
export const NoTransactions = ({ monthName }: { monthName: string }) => {
  const { t } = usePlanningTranslations();
  return (
    <EmptyState
      size="compact"
      icon={<Receipt aria-hidden="true" />}
      title={t("budgetWidget.noTransactions", { month: monthName })}
      action={
        <Link to="/planning/budget/transactions" className={cn(buttonVariants({ variant: "outline" }))}>
          {t("nav.budgetTransactions")}
        </Link>
      }
    />
  );
};
