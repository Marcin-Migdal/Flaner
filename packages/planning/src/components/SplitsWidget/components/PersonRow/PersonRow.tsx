import { useMoneyFormatter } from "@flaner/shared/hooks";
import { Avatar, Badge, Button, OverflowTooltip, Skeleton } from "@flaner/ui-components";
import { Clock, HandCoins } from "lucide-react";
import { Link } from "react-router";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { UserDebt } from "../../getSplitsOverview";
import { personAmountVariants, personRowStyles as styles } from "./PersonRow.styles";

type PersonRowProps = {
  groupId: string;
  debt: UserDebt;
  /** The other person; undefined while their name loads */
  name?: string;
  avatarUrl?: string;
  /** The user has recorded a settlement that the other person has not confirmed yet */
  isWaiting: boolean;
  /** Records a payment of this debt; without it there is no button */
  onSettle?: () => void;
};

/** One debt between the user and another person: "anna · You pay 80,00 zł"; leads to the split group, "Settle up" to the payment form. */
export const PersonRow = ({ groupId, debt, name, avatarUrl, isWaiting, onSettle }: PersonRowProps) => {
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const amount = format(debt.amount, debt.currency);

  return (
    <div className={styles.root}>
      <OverflowTooltip content={name}>
        <Link to={{ pathname: "/planning/splits", hash: groupId }} className={styles.link}>
          {name === undefined ? (
            <Skeleton className={styles.avatar} />
          ) : (
            <Avatar aria-hidden="true" className={styles.avatar} name={name} src={avatarUrl} />
          )}
          <span className={styles.body}>
            {name === undefined ? <Skeleton className={styles.nameSkeleton} /> : <span className={styles.name}>{name}</span>}
            <span className={personAmountVariants({ isOwn: debt.isOwn })}>
              {debt.isOwn ? t("splitsWidget.youPay", { amount }) : t("splitsWidget.paysYou", { amount })}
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
      {onSettle && (
        <Button
          variant="outline"
          size="lg"
          aria-label={t("splitsWidget.settleUpDebt", { name: name ?? "…", amount })}
          className={styles.settle}
          onClick={onSettle}
        >
          <HandCoins aria-hidden="true" className={styles.settleIcon} />
          <span className={styles.settleText}>{t("splits.actions.settleUp")}</span>
        </Button>
      )}
    </div>
  );
};
