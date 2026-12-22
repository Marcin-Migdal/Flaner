import { useAuth } from "@flaner/shared/context";
import { useMoneyFormatter } from "@flaner/shared/hooks";
import { Avatar, OverflowTooltip } from "@flaner/ui-components";
import { CheckCircle2 } from "lucide-react";
import { useMemo } from "react";
import type { Settlement, SplitGroup } from "../../../../api/splits";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { SplitGroupMember } from "../../../../hooks/useSplitGroupMembers";
import type { Debt } from "../../../../utils/debtSimplification";
import { formatSigned } from "../../../../utils/formatSigned";
import { getMaxSettleAmount, getPendingAmount, getUserBalances } from "../../../../utils/splitLedger";
import { SplitsPanel } from "../SplitsPanel";
import { balancesTabStyles as styles, personAmountVariants } from "./BalancesTab.styles";
import { DebtRow } from "./components/DebtRow";

export type BalancesTabProps = {
  group: SplitGroup;
  members: SplitGroupMember[];
  settlements: Settlement[];
  /** Debts in the group's active mode (simplified or pairwise), in display order. */
  debts: Debt[];
  getMember: (userId: string) => SplitGroupMember;
  getMemberName: (userId: string) => string;
  onSettleDebt: (debt: Debt) => void;
};

/** Who pays whom, and each person's balance. */
export const BalancesTab = ({
  group,
  members,
  settlements,
  debts,
  getMember,
  getMemberName,
  onSettleDebt,
}: BalancesTabProps) => {
  const { user } = useAuth();
  const currentUserId = user?.uid ?? "";
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const primaryCurrency = group.defaultCurrency;

  const people = useMemo(() => {
    const primaryBalances = group.balances[primaryCurrency] ?? {};
    return [...members]
      .sort((a, b) => (primaryBalances[b.id] ?? 0) - (primaryBalances[a.id] ?? 0))
      .map((member) => ({
        member,
        balances: Object.entries(getUserBalances(group, member.id)).sort(
          ([a], [b]) => Number(b === primaryCurrency) - Number(a === primaryCurrency) || a.localeCompare(b),
        ),
      }));
  }, [members, group, primaryCurrency]);

  const getState = (amounts: number[]) => {
    if (amounts.length === 0) return t("splits.balances.settled");
    if (amounts.every((amount) => amount > 0)) return t("splits.balances.getsBack");
    if (amounts.every((amount) => amount < 0)) return t("splits.balances.owes");
    return t("splits.balances.mixed");
  };

  return (
    <div className={styles.root}>
      <SplitsPanel title={t("splits.balances.transfers", { count: debts.length })}>
        {debts.length === 0 ? (
          <p className={styles.settled}>
            <CheckCircle2 aria-hidden="true" className={styles.settledIcon} />
            {t("splits.balances.allSettled")}
          </p>
        ) : (
          <ul className={styles.rows}>
            {debts.map((debt) => {
              const pair = { payerId: debt.from, receiverId: debt.to, currency: debt.currency };
              const pendingAmount = getPendingAmount(settlements, pair);
              const isOwn = debt.from === currentUserId || debt.to === currentUserId;
              // Nothing left to record while the whole debt waits for a confirmation
              const canSettle = isOwn && getMaxSettleAmount(group, settlements, pair) > 0;

              return (
                <DebtRow
                  key={`${debt.currency}-${debt.from}-${debt.to}`}
                  from={getMember(debt.from)}
                  to={getMember(debt.to)}
                  fromName={getMemberName(debt.from)}
                  toName={getMemberName(debt.to)}
                  amount={format(debt.amount, debt.currency)}
                  pendingAmount={pendingAmount > 0 ? format(pendingAmount, debt.currency) : undefined}
                  onSettle={canSettle ? () => onSettleDebt(debt) : undefined}
                />
              );
            })}
          </ul>
        )}
      </SplitsPanel>

      <SplitsPanel title={t("splits.balances.people")}>
        <ul className={styles.rows}>
          {people.map(({ member, balances }) => (
            <li key={member.id} className={styles.personRow}>
              <Avatar aria-hidden="true" className={styles.personAvatar} name={member.name} src={member.avatarUrl} />
              <div className={styles.personBody}>
                <OverflowTooltip content={member.name}>
                  <span className={styles.personName}>{member.name}</span>
                </OverflowTooltip>
                <span className={styles.personState}>{getState(balances.map(([, amount]) => amount))}</span>
              </div>
              <div className={styles.personAmounts}>
                {balances.length === 0 ? (
                  <span className={personAmountVariants({ tone: "neutral" })}>{format(0, primaryCurrency)}</span>
                ) : (
                  balances.map(([currency, amount]) => (
                    <span key={currency} className={personAmountVariants({ tone: amount > 0 ? "positive" : "negative" })}>
                      {formatSigned(amount, (absolute) => format(absolute, currency))}
                    </span>
                  ))
                )}
              </div>
            </li>
          ))}
        </ul>
      </SplitsPanel>
    </div>
  );
};
