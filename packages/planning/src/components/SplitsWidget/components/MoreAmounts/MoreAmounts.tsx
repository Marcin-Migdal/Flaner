import { cn } from "@flaner/shared/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@flaner/ui-components";
import { useState } from "react";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { moreAmountsStyles as styles } from "./MoreAmounts.styles";

type MoreAmountsProps = {
  /** Formatted amounts in the currencies that do not fit */
  amounts: string[];
  className?: string;
};

/** "+2" with the amounts it stands for in a tooltip (hover, focus or tap). */
export const MoreAmounts = ({ amounts, className }: MoreAmountsProps) => {
  const { t } = usePlanningTranslations();
  const [open, setOpen] = useState(false);

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger
          type="button"
          className={cn(styles.trigger, className)}
          aria-label={t("splitsWidget.moreCurrencies", { count: amounts.length })}
          onClick={(event) => {
            // Radix closes a tooltip on click and never opens it by touch: a tap opens it here
            event.preventDefault();
            setOpen(true);
          }}
        >
          +{amounts.length}
        </TooltipTrigger>
        <TooltipContent>
          {amounts.map((amount) => (
            <span key={amount} className={styles.amount}>
              {amount}
            </span>
          ))}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};
