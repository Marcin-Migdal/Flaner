import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@flaner/ui-components";
import { ShieldAlert } from "lucide-react";
import type { BudgetPerson } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { SafetyCode } from "../SafetyCode";
import { keyChangeWarningDialogStyles as styles } from "./KeyChangeWarningDialog.styles";

export type KeyChangeWarningDialogProps = {
  /** The friend whose published key differs from the pin; the dialog is open while it is set. */
  friend: BudgetPerson | null;
  /** Trust the new key and invite. */
  onConfirm: () => void;
  onCancel: () => void;
  isBusy?: boolean;
};

/**
 * Key change warning (ADR 0003 §3): the friend's key changed since the user last shared with them. The invitation
 * waits until the user trusts the new key, ideally after comparing the Safety code.
 */
export const KeyChangeWarningDialog = ({ friend, onConfirm, onCancel, isBusy }: KeyChangeWarningDialogProps) => {
  const { t } = usePlanningTranslations();
  const name = friend?.username;

  return (
    <Dialog open={friend !== null} onOpenChange={(open) => !open && !isBusy && onCancel()}>
      <DialogContent showCloseButton={!isBusy}>
        <DialogHeader>
          <DialogTitle>{t("budget.keyChange.title", { name })}</DialogTitle>
          <DialogDescription>{t("budget.keyChange.description", { name })}</DialogDescription>
        </DialogHeader>
        <Alert variant="destructive">
          <ShieldAlert aria-hidden="true" />
          <AlertDescription>{t("budget.keyChange.compareFirst", { name })}</AlertDescription>
        </Alert>
        {friend && <SafetyCode otherId={friend.uid} />}
        <p className={styles.hint}>{t("budget.keyChange.trustNote", { name })}</p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} disabled={isBusy}>
            {t("budget.actions.cancel")}
          </Button>
          <Button type="button" variant="destructive" isBusy={isBusy} onClick={onConfirm}>
            {t("budget.keyChange.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
