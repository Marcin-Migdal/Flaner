import { useMoneyFormatter } from "@flaner/shared/hooks";
import { OverflowTooltip, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@flaner/ui-components";
import { Link } from "react-router";
import { formatSigned } from "../../../../utils/formatSigned";
import type { CurrencyAmount, UnsettledGroup } from "../../getSplitsOverview";
import { groupBalanceVariants, groupRowStyles as styles, groupRowVariants } from "./GroupRow.styles";

/** Lines of text a row has room for */
const MAX_LINES = 2;

type GroupRowProps = {
  group: UnsettledGroup;
  /** People follow it */
  isHeading: boolean;
};

const getTone = (amount: number) => {
  if (amount === 0) return "neutral";
  return amount > 0 ? "positive" : "negative";
};

/** A split group and the user's balance in it, per currency; leads to the split group. */
export const GroupRow = ({ group, isHeading }: GroupRowProps) => {
  const { format } = useMoneyFormatter();
  const { id, name, balances } = group;
  const formatBalance = ({ amount, currency }: CurrencyAmount) => formatSigned(amount, (absolute) => format(absolute, currency));

  const shown = balances.length > MAX_LINES ? balances.slice(0, 1) : balances;
  const hiddenCount = balances.length - shown.length;

  const link = (
    <Link to={{ pathname: "/planning/splits", hash: id }} className={groupRowVariants({ isHeading })}>
      <span className={styles.name}>{name}</span>
      <span className={styles.balances}>
        {shown.map((balance, index) => (
          <span key={balance.currency} className={groupBalanceVariants({ tone: getTone(balance.amount), isFirst: index === 0 })}>
            {formatBalance(balance)}
          </span>
        ))}
        {hiddenCount > 0 && <span className={styles.more}>+{hiddenCount}</span>}
      </span>
    </Link>
  );

  if (hiddenCount === 0) return <OverflowTooltip content={name}>{link}</OverflowTooltip>;
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent>
          <span className={styles.tooltipLine}>{name}</span>
          {balances.map((balance) => (
            <span key={balance.currency} className={styles.tooltipLine}>
              {formatBalance(balance)}
            </span>
          ))}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};
