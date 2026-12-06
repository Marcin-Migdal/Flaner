import { Skeleton } from "@flaner/ui-components";
import { useGetBudgetSafetyCodeQuery } from "../../../../hooks/api/query";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { safetyCodeStyles as styles } from "./SafetyCode.styles";

const GROUP = /.{5}/g;

export type SafetyCodeProps = {
  /** The member or friend the code is shared with. */
  otherId: string;
};

/** The user's Safety code with another member or friend, in four groups of five digits. */
export const SafetyCode = ({ otherId }: SafetyCodeProps) => {
  const { t } = usePlanningTranslations();
  const code = useGetBudgetSafetyCodeQuery(otherId);

  if (code.isPending) return <Skeleton className={styles.skeleton} />;
  if (code.isError || code.data === null) return <p className={styles.unavailable}>{t("budget.safetyCode.unavailable")}</p>;

  return (
    <p className={styles.code} aria-label={t("budget.safetyCode.label")}>
      {code.data.match(GROUP)?.map((group, index) => (
        <span key={index}>{group}</span>
      ))}
    </p>
  );
};
