import { Button } from "@flaner/ui-components";
import { HandCoins, Plus } from "lucide-react";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { splitGroupActionsVariants } from "./SplitGroupActions.styles";

export type SplitGroupActionsProps = {
  /** The header shows "⋮" (the group's creator). */
  besideMenu: boolean;
  onAddExpense: () => void;
  onSettleUp: () => void;
};

/** "Add expense" and "Settle up". */
export const SplitGroupActions = ({ besideMenu, onAddExpense, onSettleUp }: SplitGroupActionsProps) => {
  const { t } = usePlanningTranslations();
  return (
    <div className={splitGroupActionsVariants({ besideMenu })}>
      <Button type="button" size="xl" onClick={onAddExpense}>
        <Plus aria-hidden="true" />
        {t("splits.actions.addExpense")}
      </Button>
      <Button type="button" variant="outline" size="xl" onClick={onSettleUp}>
        <HandCoins aria-hidden="true" />
        {t("splits.actions.settleUp")}
      </Button>
    </div>
  );
};
