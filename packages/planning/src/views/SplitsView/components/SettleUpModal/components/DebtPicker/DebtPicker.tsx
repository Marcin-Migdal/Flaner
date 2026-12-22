import { useMoneyFormatter } from "@flaner/shared/hooks";
import { HandCoins } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import type { SplitGroupMember } from "../../../../../../hooks/useSplitGroupMembers";
import type { Debt } from "../../../../../../utils/debtSimplification";
import { MemberPairAvatars } from "../../../MemberPairAvatars";
import { MemberPairNames } from "../../../MemberPairNames";
import { getDebtKey, OTHER_PAYMENT } from "./debtKey";
import { debtPickerStyles as styles } from "./DebtPicker.styles";

export type DebtPickerProps = {
  /** Debts with what is still to pay as their amount. */
  debts: Debt[];
  membersById: Map<string, SplitGroupMember>;
  /** `getDebtKey` of the picked debt or `OTHER_PAYMENT`. */
  value: string;
  onPickDebt: (debt: Debt) => void;
  onPickOther: () => void;
};

/** Radio rows: the open debts ("anna → You, 240,00 zł to pay"), then "Other payment". */
export const DebtPicker = ({ debts, membersById, value, onPickDebt, onPickOther }: DebtPickerProps) => {
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const groupName = useId();

  // On opening, brings the picked debt into view in a long list
  const debtsRef = useRef<HTMLDivElement>(null);
  useEffect(() => debtsRef.current?.querySelector<HTMLInputElement>("input:checked")?.focus(), []);

  const getPerson = (id: string) => {
    const member = membersById.get(id) ?? { id, name: t("splits.unknownUser"), isCurrentUser: false };
    return { member, name: member.isCurrentUser ? t("splits.you") : member.name };
  };

  return (
    <fieldset className={styles.root}>
      <legend className={styles.legend}>{t("splits.settleModal.pick")}</legend>
      <div className={styles.strip} aria-hidden="true">
        {t("splits.settleModal.pick")}
      </div>
      <div ref={debtsRef} className={styles.debts}>
        {debts.map((debt) => {
          const key = getDebtKey(debt);
          const from = getPerson(debt.from);
          const to = getPerson(debt.to);
          return (
            <label key={key} className={styles.option}>
              <MemberPairAvatars from={from.member} to={to.member} fromName={from.name} toName={to.name} />
              <span className={styles.body}>
                <MemberPairNames from={from.name} to={to.name} />
                <span className={styles.meta}>
                  {t("splits.settleModal.toPay", { amount: format(debt.amount, debt.currency) })}
                </span>
              </span>
              <input
                type="radio"
                className="peer sr-only"
                name={groupName}
                checked={value === key}
                onChange={() => onPickDebt(debt)}
              />
              <span aria-hidden="true" className={styles.radio} />
            </label>
          );
        })}
      </div>
        <label className={styles.option}>
          <span className={styles.otherIcon}>
            <HandCoins aria-hidden="true" className="size-5" />
          </span>
          <span className={styles.body}>
            <span className={styles.title}>{t("splits.settleModal.other")}</span>
            <span className={styles.meta}>{t("splits.settleModal.otherDesc")}</span>
          </span>
          <input
            type="radio"
            className="peer sr-only"
            name={groupName}
            checked={value === OTHER_PAYMENT}
            onChange={onPickOther}
          />
          <span aria-hidden="true" className={styles.radio} />
        </label>
    </fieldset>
  );
};
