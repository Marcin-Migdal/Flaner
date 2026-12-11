import { cn } from "@flaner/shared/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@flaner/ui-components";
import { Check, Repeat } from "lucide-react";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { importRecurringToggleStyles as styles } from "./ImportRecurringToggle.styles";

export type ImportRecurringToggleProps = {
  /** The guessed repeat rule in words. */
  rule: string;
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
};

/**
 * Import preview: the Recurring? pill on the newest file row of a Recurring suggestion (off by default). It stays
 * short ("Recurring"); the guessed rule is in its tooltip and accessible name.
 */
export const ImportRecurringToggle = ({ rule, pressed, onPressedChange }: ImportRecurringToggleProps) => {
  const { t } = usePlanningTranslations();

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-pressed={pressed}
            aria-label={t(pressed ? "budget.import.preview.recurring.willAdd" : "budget.import.preview.recurring.add", { rule })}
            className={cn(styles.root, pressed ? styles.on : styles.off)}
            onClick={() => onPressedChange(!pressed)}
          >
            {pressed ? <Check aria-hidden="true" /> : <Repeat aria-hidden="true" />}
            {t(pressed ? "budget.import.preview.recurring.on" : "budget.import.preview.recurring.off")}
          </button>
        </TooltipTrigger>
        <TooltipContent>{t("budget.import.preview.recurring.onWithRule", { rule })}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};
