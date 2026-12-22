import { useAuth } from "@flaner/shared/context";
import { useMoneyFormatter } from "@flaner/shared/hooks";
import { OverflowTooltip } from "@flaner/ui-components";
import { ChevronRight, Wallet } from "lucide-react";
import type { SplitGroup } from "../../../../../../api/splits";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import { getUserStanding } from "../../../../../../utils/splitLedger";
import {
  splitGroupBalanceVariants,
  splitGroupCardStyles as styles,
  splitGroupCardVariants,
} from "./SplitGroupCard.styles";

export type SplitGroupCardProps = {
  group: SplitGroup;
  isActive: boolean;
  onSelect: () => void;
};

/** A split group in the list: its name and the user's balance in one line ("na minus 30,00 zł · na plus 5,00 €"). */
export const SplitGroupCard = ({ group, isActive, onSelect }: SplitGroupCardProps) => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  const { format, formatList } = useMoneyFormatter();

  const { plus, minus, debts } = getUserStanding(group, user?.uid ?? "");
  const isOnPlus = Object.keys(plus).length > 0;
  const isOnMinus = Object.keys(minus).length > 0;

  const getBalance = () => {
    if (debts.length === 0) return t("splits.list.settled");
    // Debts both ways that cancel out
    if (!isOnPlus && !isOnMinus) return t("splits.list.even", { amount: format(0, group.defaultCurrency) });
    return [
      isOnMinus && t("splits.list.onMinus", { amount: formatList(minus, group.defaultCurrency) }),
      isOnPlus && t("splits.list.onPlus", { amount: formatList(plus, group.defaultCurrency) }),
    ]
      .filter(Boolean)
      .join(" · ");
  };
  const balance = getBalance();
  const tone = isOnMinus ? "negative" : isOnPlus ? "positive" : "neutral";

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={isActive || undefined}
      className={splitGroupCardVariants({ active: isActive })}
    >
      <span className={styles.iconWrapper}>
        <Wallet aria-hidden="true" className={styles.icon} />
      </span>
      <span className={styles.body}>
        <OverflowTooltip content={group.name}>
          <span className={styles.name}>{group.name}</span>
        </OverflowTooltip>
        <OverflowTooltip content={balance}>
          <span className={splitGroupBalanceVariants({ tone })}>{balance}</span>
        </OverflowTooltip>
      </span>
      <ChevronRight aria-hidden="true" className={styles.chevron} />
    </button>
  );
};
