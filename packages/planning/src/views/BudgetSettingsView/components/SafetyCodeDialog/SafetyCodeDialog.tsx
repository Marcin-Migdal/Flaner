import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@flaner/ui-components";
import type { BudgetPerson } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { SafetyCode } from "../SafetyCode";
import { safetyCodeDialogStyles as styles } from "./SafetyCodeDialog.styles";

export type SafetyCodeDialogProps = {
  /** The member to compare the code with; the dialog is open while it is set. */
  member: BudgetPerson | null;
  onClose: () => void;
};

/** Compare codes: the Safety code with another member and what a match or a difference means. Optional, blocks nothing. */
export const SafetyCodeDialog = ({ member, onClose }: SafetyCodeDialogProps) => {
  const { t } = usePlanningTranslations();
  const name = member?.username;

  return (
    <Dialog open={member !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("budget.safetyCode.title", { name })}</DialogTitle>
          <DialogDescription>{t("budget.safetyCode.description", { name })}</DialogDescription>
        </DialogHeader>
        {member && <SafetyCode otherId={member.uid} />}
        <ul className={styles.outcomes}>
          <li>{t("budget.safetyCode.match", { name })}</li>
          <li>{t("budget.safetyCode.mismatch")}</li>
        </ul>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("budget.safetyCode.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
