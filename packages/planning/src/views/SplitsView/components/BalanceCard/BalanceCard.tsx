import { useMoneyFormatter } from "@flaner/shared/hooks";
import { OverflowTooltip } from "@flaner/ui-components";
import type { AmountsByCurrency } from "../../../../api/splits";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { formatSigned } from "../../../../utils/formatSigned";
import { getDebtKey, type UserStanding } from "../../../../utils/splitLedger";
import { balanceAmountVariants, balanceCardStyles as styles, barSegmentVariants } from "./BalanceCard.styles";

const MAX_PEOPLE = 5;
/** Each next person's part of the bar is paler, down to this opacity. */
const MIN_SEGMENT_OPACITY = 0.3;

export type BalanceCardProps = {
  currentUserId: string;
  defaultCurrency: string;
  standing: UserStanding;
  totalSpent: AmountsByCurrency;
  getMemberName: (userId: string) => string;
};

/** The user's balance in the group: what they are owed or owe (one amount per currency), with whom, and the total spent. */
export const BalanceCard = ({ currentUserId, defaultCurrency, standing, totalSpent, getMemberName }: BalanceCardProps) => {
  const { t } = usePlanningTranslations();
  const { format, formatList } = useMoneyFormatter();
  const { plus, minus, debts } = standing;

  const balances = [
    ...Object.entries(plus).map(([currency, amount]) => ({ currency, amount, tone: "positive" as const })),
    ...Object.entries(minus).map(([currency, amount]) => ({ currency, amount, tone: "negative" as const })),
  ].sort(
    (a, b) =>
      Number(b.currency === defaultCurrency) - Number(a.currency === defaultCurrency) || a.currency.localeCompare(b.currency),
  );

  const isOwedToUser = (debt: (typeof debts)[number]) => debt.to === currentUserId;
  // Both directions in one currency: the headline is the difference, so each person's amount needs its sign
  const hasMixedDebts = (currency: string) => {
    const inCurrency = debts.filter((debt) => debt.currency === currency);
    return inCurrency.some(isOwedToUser) && !inCurrency.every(isOwedToUser);
  };

  const people = [...debts].sort((a, b) => b.amount - a.amount);
  const visiblePeople = people.slice(0, MAX_PEOPLE);
  const hiddenCount = people.length - visiblePeople.length;

  // The bar shows shares of one sum: only for one currency and one direction
  const barTone = balances.length === 1 && !hasMixedDebts(balances[0].currency) ? balances[0].tone : null;

  // Debts of another currency may still be there when they cancel out
  const barDebts = barTone ? people.filter((debt) => debt.currency === balances[0].currency) : [];

  const balanceLabel = (tone: "positive" | "negative", isFirst: boolean) => {
    if (tone === "positive") return t(isFirst ? "splits.balanceCard.onPlus" : "splits.balanceCard.andOnPlus");
    return t(isFirst ? "splits.balanceCard.onMinus" : "splits.balanceCard.andOnMinus");
  };

  return (
    <div className={styles.root}>
      <div className={styles.top}>
        {balances.map(({ currency, amount, tone }, index) => (
          <div key={currency} className={styles.balance}>
            <span className={styles.label}>{balanceLabel(tone, index === 0)}</span>
            <span className={balanceAmountVariants({ tone })}>{format(amount, currency)}</span>
          </div>
        ))}
        {balances.length === 0 && (
          <div className={styles.balance}>
            <span className={styles.label}>
              {debts.length === 0 ? t("splits.balanceCard.settled") : t("splits.balanceCard.even")}
            </span>
            <span className={balanceAmountVariants()}>{format(0, defaultCurrency)}</span>
          </div>
        )}
        <div className={styles.total}>
          <span className={styles.totalLabel}>{t("splits.balanceCard.totalSpent")}</span>
          <span className={styles.totalAmount}>{formatList(totalSpent, defaultCurrency)}</span>
        </div>
      </div>

      {barTone && (
        <div className={styles.bar} aria-hidden="true">
          {barDebts.map((debt, index) => (
            <span
              key={getDebtKey(debt)}
              className={barSegmentVariants({ tone: barTone })}
              style={{
                flexGrow: debt.amount,
                flexBasis: 0,
                opacity: 1 - (index / Math.max(barDebts.length, 2)) * (1 - MIN_SEGMENT_OPACITY),
              }}
            />
          ))}
        </div>
      )}

      {people.length > 0 && (
        <ul className={styles.people}>
          {visiblePeople.map((debt) => {
            const isPlus = isOwedToUser(debt);
            const name = getMemberName(isPlus ? debt.from : debt.to);
            return (
              <li key={getDebtKey(debt)} className={styles.person}>
                <OverflowTooltip content={name}>
                  <span className={styles.personName}>{name}</span>
                </OverflowTooltip>
                <span className={styles.personAmount}>
                  {hasMixedDebts(debt.currency)
                    ? formatSigned(isPlus ? debt.amount : -debt.amount, (amount) => format(amount, debt.currency))
                    : format(debt.amount, debt.currency)}
                </span>
              </li>
            );
          })}
          {hiddenCount > 0 && <li className={styles.morePeople}>{t("splits.balanceCard.morePeople", { count: hiddenCount })}</li>}
        </ul>
      )}
    </div>
  );
};
