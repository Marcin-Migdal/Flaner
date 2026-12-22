import { Button, OverflowTooltip } from "@flaner/ui-components";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import type { SplitGroupMember } from "../../../../../../hooks/useSplitGroupMembers";
import { MemberPairAvatars } from "../../../MemberPairAvatars";
import { MemberPairNames } from "../../../MemberPairNames";
import { debtRowStyles as styles } from "./DebtRow.styles";

export type DebtRowProps = {
  from: SplitGroupMember;
  to: SplitGroupMember;
  fromName: string;
  toName: string;
  /** Formatted amounts. */
  amount: string;
  /** The part already reported and waiting for the receiver's confirmation. */
  pendingAmount?: string;
  /** Records a payment of this debt; without it (someone else's debt) there is no button. */
  onSettle?: () => void;
};

/** "anna → You, 240,00 zł · 50,00 zł waiting" with "Settle" for the user's own debts. */
export const DebtRow = ({ from, to, fromName, toName, amount, pendingAmount, onSettle }: DebtRowProps) => {
  const { t } = usePlanningTranslations();
  const pending = pendingAmount && t("splits.balances.pending", { amount: pendingAmount });

  return (
    <li className={styles.root}>
      <MemberPairAvatars from={from} to={to} fromName={fromName} toName={toName} />
      <div className={styles.body}>
        <MemberPairNames from={fromName} to={toName} />
        <OverflowTooltip content={[amount, pending].filter(Boolean).join(" · ")}>
          <span className={styles.meta}>
            <span>{amount}</span>
            {pending && ` · ${pending}`}
          </span>
        </OverflowTooltip>
      </div>
      {onSettle && (
        <Button type="button" variant="outline" size="lg" className={styles.settle} onClick={onSettle}>
          {t("splits.balances.settle")}
        </Button>
      )}
    </li>
  );
};
