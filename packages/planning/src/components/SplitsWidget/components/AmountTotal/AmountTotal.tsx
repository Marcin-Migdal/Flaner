import { useMoneyFormatter } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import { OverflowTooltip } from "@flaner/ui-components";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { useId } from "react";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { CurrencyAmount } from "../../getSplitsOverview";
import { MoreAmounts } from "../MoreAmounts";
import {
  amountToneVariants,
  amountTotalStyles as styles,
  mainAmountVariants,
  moreAmountsVariants,
  totalIconVariants,
} from "./AmountTotal.styles";

type AmountTotalProps = {
  kind: "owes" | "isOwed";
  /** The main currency first; empty when there is nothing */
  amounts: CurrencyAmount[];
  emptyCurrency: string;
};

const getLength = ({ length }: string) => {
  if (length <= 9) return "short";
  if (length <= 12) return "medium";
  return length <= 14 ? "long" : "huge";
};

/** The two amounts fit in one line of a wide total: in characters of the second, a large one takes about 1.5 */
const canShowSecond = (first: string, second?: string): second is string => !!second && first.length * 1.5 + second.length <= 26;

/** "You owe" or "You are owed": the first currency large, then the others if they fit, otherwise "+2" with a tooltip. */
export const AmountTotal = ({ kind, amounts, emptyCurrency }: AmountTotalProps) => {
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const labelId = useId();
  const label = t(kind === "owes" ? "splitsWidget.youOwe" : "splitsWidget.youAreOwed");
  const Icon = kind === "owes" ? ArrowUpRight : ArrowDownLeft;

  const [first = format(0, emptyCurrency), ...rest] = amounts.map(({ amount, currency }) => format(amount, currency));
  const [second, ...others] = rest;
  const hasSecond = canShowSecond(first, second);
  const tone = amountToneVariants({ tone: amounts.length > 0 ? kind : "none" });

  return (
    <div role="group" aria-labelledby={labelId} className={styles.root}>
      <div className={styles.labelRow}>
        <Icon aria-hidden="true" className={totalIconVariants({ kind })} />
        <OverflowTooltip content={label}>
          <span id={labelId} className={styles.label}>
            {label}
          </span>
        </OverflowTooltip>
        {rest.length > 0 && (
          <MoreAmounts amounts={rest} className={cn(moreAmountsVariants({ place: hasSecond ? "labelNarrowOnly" : "label" }), tone)} />
        )}
      </div>
      <div className={cn(styles.amounts, tone)}>
        <span className={mainAmountVariants({ length: getLength(first) })}>{first}</span>
        {hasSecond && <span className={styles.second}>{second}</span>}
        {hasSecond && others.length > 0 && (
          <MoreAmounts amounts={others} className={cn(moreAmountsVariants({ place: "amounts" }), tone)} />
        )}
      </div>
    </div>
  );
};
