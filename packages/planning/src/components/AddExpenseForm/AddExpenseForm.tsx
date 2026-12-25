import type { QuickActionFormProps } from "@flaner/shared/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@flaner/ui-components";
import { useSplitGroupChoice } from "../../hooks/useSplitGroupChoice";
import { useSplitGroupMembers } from "../../hooks/useSplitGroupMembers";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { ExpenseModal } from "../../views/SplitsView/components/ExpenseModal";
import { SplitGroupField } from "../SplitGroupField";
import { SplitGroupUnavailable } from "../SplitGroupUnavailable";

/** The quick action "Add an expense" on Start (loaded by core through the `./AddExpenseForm` expose). */
export const AddExpenseForm = ({ open = false, onOpenChange }: QuickActionFormProps) => {
  const { t } = usePlanningTranslations();
  const { groups, group, pick } = useSplitGroupChoice(open, ([latest]) => latest);
  const { members, isLoading } = useSplitGroupMembers(group ?? null);

  if (!groups?.length || !group) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("splits.expenseModal.title")}</DialogTitle>
          </DialogHeader>
          <SplitGroupUnavailable isMissing={!!groups} />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <ExpenseModal
      open={open}
      onOpenChange={(isOpen) => onOpenChange?.(isOpen)}
      // As it was when picked: a change made by someone else must not clear what the user has typed
      group={group}
      // A name that is still loading is not an unknown user
      members={isLoading ? members.map((member) => ({ ...member, name: "…" })) : members}
      groupField={<SplitGroupField groups={groups} value={group.id} onPick={pick} />}
    />
  );
};

export default AddExpenseForm;
