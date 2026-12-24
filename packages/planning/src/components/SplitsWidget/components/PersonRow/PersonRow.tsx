import { useMoneyFormatter } from "@flaner/shared/hooks";
import { Avatar, Badge, OverflowTooltip, Skeleton } from "@flaner/ui-components";
import { Clock } from "lucide-react";
import { Link } from "react-router";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { Debt } from "../../../../utils/debtSimplification";
import { personAmountVariants, personRowStyles as styles } from "./PersonRow.styles";

type PersonRowProps = {
  groupId: string;
  debt: Debt;
  /** The user pays it */
  isOwn: boolean;
  /** The other person; undefined while their name loads */
  name?: string;
  avatarUrl?: string;
  /** The user has recorded a settlement that the other person has not confirmed yet */
  isWaiting: boolean;
};

/** One debt between the user and another person: "anna · You pay 80,00 zł"; leads to the split group. */
export const PersonRow = ({ groupId, debt, isOwn, name, avatarUrl, isWaiting }: PersonRowProps) => {
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const amount = format(debt.amount, debt.currency);

  return (
    <OverflowTooltip content={name}>
      <Link to={{ pathname: "/planning/splits", hash: groupId }} className={styles.root}>
        {name === undefined ? (
          <Skeleton className={styles.avatar} />
        ) : (
          <Avatar aria-hidden="true" className={styles.avatar} name={name} src={avatarUrl} />
        )}
        <span className={styles.body}>
          {name === undefined ? <Skeleton className={styles.nameSkeleton} /> : <span className={styles.name}>{name}</span>}
          <span className={personAmountVariants({ isOwn })}>
            {isOwn ? t("splitsWidget.youPay", { amount }) : t("splitsWidget.paysYou", { amount })}
          </span>
        </span>
        {isWaiting && (
          <Badge variant="warning" className={styles.waiting}>
            <Clock aria-hidden="true" />
            <span className={styles.waitingLong}>{t("splitsWidget.waiting")}</span>
            <span aria-hidden="true" className={styles.waitingShort}>
              {t("splitsWidget.waitingShort")}
            </span>
          </Badge>
        )}
      </Link>
    </OverflowTooltip>
  );
};
