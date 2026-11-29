import { useMoneyFormatter } from "@flaner/shared/hooks";
import { ChartContainer, RankedList } from "@flaner/ui-components";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { TopPayee } from "../../../../utils/budgetAnalysis";
import { summaryPayeesCardStyles as styles } from "./SummaryPayeesCard.styles";

export type SummaryPayeesCardProps = {
  payees: TopPayee[];
  rangeLabel: string;
  mainCurrency: string;
};

/** Top payees of the range (recurring payments left out): the total and the number of payments of each. */
export const SummaryPayeesCard = ({ payees, rangeLabel, mainCurrency }: SummaryPayeesCardProps) => {
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const title = t("budget.summary.analysis.payees.title");

  return (
    <ChartContainer title={title} description={t("budget.summary.analysis.payees.description", { range: rangeLabel })}>
      {payees.length === 0 ? (
        <p className={styles.empty}>{t("budget.summary.analysis.payees.empty")}</p>
      ) : (
        <RankedList
          label={title}
          items={payees.map(({ id, name, total, count }) => ({
            id,
            label: t("budget.summary.analysis.payees.item", { name, count }),
            value: total,
            color: 1,
          }))}
          formatValue={(value) => format(value, mainCurrency)}
        />
      )}
    </ChartContainer>
  );
};
