import { useAuth } from "@flaner/shared/context";
import type { QuickActionFormProps } from "@flaner/shared/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@flaner/ui-components";
import type { SplitGroup } from "../../api/splits";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { useSplitGroupChoice } from "../../hooks/useSplitGroupChoice";
import type { Debt } from "../../utils/debtSimplification";
import { getUserStanding } from "../../utils/splitLedger";
import { SplitGroupField } from "../SplitGroupField";
import { SplitGroupUnavailable } from "../SplitGroupUnavailable";
import { addSettlementFormStyles as styles } from "./AddSettlementForm.styles";
import { GroupSettlement } from "./components/GroupSettlement";

export type AddSettlementFormProps = QuickActionFormProps & {
  /** What the Splits widget fills in: the debt whose button was clicked */
  initialGroupId?: string;
  initialDebt?: Debt;
};

/**
 * "Settle up" on Start: the quick action (loaded by core through the `./AddSettlementForm` expose) and the button at a
 * debt in the Splits widget.
 */
export const AddSettlementForm = ({ open = false, onOpenChange, initialGroupId, initialDebt }: AddSettlementFormProps) => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  const { groups, group, pick } = useSplitGroupChoice(open, (all) =>
    // Which of several debts to pay is not for us to guess
    all.length === 1 ? all[0] : all.find(({ id }) => id === initialGroupId),
  );

  const hasDebts = (candidate: SplitGroup) => getUserStanding(candidate, user?.uid ?? "").debts.length > 0;
  const ordered = [...(groups ?? [])].sort((a, b) => Number(hasDebts(b)) - Number(hasDebts(a)));
  // Live: the form says when the balances have changed under it
  const current = group && (groups?.find(({ id }) => id === group.id) ?? group);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={styles.content}>
        <DialogHeader>
          <DialogTitle>{t("splits.settleModal.title")}</DialogTitle>
        </DialogHeader>
        {groups?.length ? (
          <>
            <SplitGroupField groups={ordered} value={current?.id} onPick={pick} />
            {current && (
              <GroupSettlement key={current.id} group={current} initialDebt={initialDebt} onClose={() => onOpenChange?.(false)} />
            )}
          </>
        ) : (
          <SplitGroupUnavailable isMissing={!!groups} />
        )}
      </DialogContent>
    </Dialog>
  );
};

export default AddSettlementForm;
