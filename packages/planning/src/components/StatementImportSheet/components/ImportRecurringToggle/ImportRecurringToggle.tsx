import { cn } from "@flaner/shared/utils";
import { Check, Repeat } from "lucide-react";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { importRecurringToggleStyles as styles } from "./ImportRecurringToggle.styles";

export type ImportRecurringToggleProps = {
  /** The guessed repeat rule in words. */
  rule: string;
  pressed: boolean;
  /** Desktop shows the rule next to "Recurring" when on; the phone row has no room for it. */
  showRule: boolean;
  onPressedChange: (pressed: boolean) => void;
};

/** Import preview: the Recurring? pill on the newest file row of a Recurring suggestion (off by default). */
export const ImportRecurringToggle = ({ rule, pressed, showRule, onPressedChange }: ImportRecurringToggleProps) => {
  const { t } = usePlanningTranslations();
  const label = pressed
    ? showRule
      ? t("budget.import.preview.recurring.onWithRule", { rule })
      : t("budget.import.preview.recurring.on")
    : t("budget.import.preview.recurring.off");

  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={t(pressed ? "budget.import.preview.recurring.willAdd" : "budget.import.preview.recurring.add", { rule })}
      title={rule}
      className={cn(styles.root, pressed ? styles.on : styles.off)}
      onClick={() => onPressedChange(!pressed)}
    >
      {pressed ? <Check aria-hidden="true" /> : <Repeat aria-hidden="true" />}
      {label}
    </button>
  );
};
