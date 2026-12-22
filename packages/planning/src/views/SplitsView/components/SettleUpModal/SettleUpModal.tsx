import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@flaner/ui-components";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { SettleUpForm, type SettleUpFormProps } from "./components/SettleUpForm";
import { settleUpModalStyles as styles } from "./SettleUpModal.styles";

export type SettleUpModalProps = SettleUpFormProps & {
  open: boolean;
};

/** "Record a payment": pick an open debt, or "Other payment" between any two people. */
export const SettleUpModal = ({ open, ...formProps }: SettleUpModalProps) => {
  const { t } = usePlanningTranslations();

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) formProps.onClose();
      }}
    >
      <DialogContent className={styles.content}>
        <DialogHeader>
          <DialogTitle>{t("splits.settleModal.title")}</DialogTitle>
          <DialogDescription>{formProps.group.name}</DialogDescription>
        </DialogHeader>
        {/* Mounted with the dialog's content, so every opening starts a fresh form */}
        <SettleUpForm {...formProps} />
      </DialogContent>
    </Dialog>
  );
};
