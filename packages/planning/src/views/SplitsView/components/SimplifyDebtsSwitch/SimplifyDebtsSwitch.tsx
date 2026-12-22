import { cn } from "@flaner/shared/utils";
import { HelpTooltip, Switch } from "@flaner/ui-components";
import { useId } from "react";
import type { SplitGroup } from "../../../../api/splits";
import { useUpdateSplitGroupMutation } from "../../../../hooks/api/mutation";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { simplifyDebtsSwitchStyles as styles } from "./SimplifyDebtsSwitch.styles";

export type SimplifyDebtsSwitchProps = {
  group: SplitGroup;
  className?: string;
};

/** "Simplify debts" with its explanation; the setting is shared by everyone in the group. */
export const SimplifyDebtsSwitch = ({ group, className }: SimplifyDebtsSwitchProps) => {
  const { t } = usePlanningTranslations();
  const switchId = useId();
  const { mutate: updateGroup, isPending } = useUpdateSplitGroupMutation({
    meta: {
      successMessageKey: undefined,
      errorMessageKey: "planning:toasts.splits.groupUpdateError",
    },
  });

  return (
    <div className={cn(styles.root, className)}>
      <label htmlFor={switchId} className={styles.label}>
        {t("splits.balances.simplify")}
      </label>
      <HelpTooltip label={t("splits.balances.simplifyHelp")} text={t("splits.balances.simplifyDesc")} />
      <Switch
        id={switchId}
        className={styles.switch}
        checked={group.simplifyDebts ?? false}
        disabled={isPending}
        onChange={(event) => updateGroup({ groupId: group.id, data: { simplifyDebts: event.target.checked } })}
      />
    </div>
  );
};
