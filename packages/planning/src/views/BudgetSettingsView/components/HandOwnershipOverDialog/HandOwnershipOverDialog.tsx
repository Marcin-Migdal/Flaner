import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@flaner/ui-components";
import { useTransferBudgetAccountOwnershipMutation } from "../../../../hooks/api/mutation";
import { useBudgetWriteErrorToast } from "../../../../hooks/useBudgetWriteErrorToast";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { BudgetAccount, BudgetPerson } from "../../../../api/budget";

/** The account and the Co-owner who becomes its owner. */
export type BudgetHandover = { account: BudgetAccount; member: BudgetPerson };

export type HandOwnershipOverDialogProps = {
  /** The dialog is open while it is set. */
  handover: BudgetHandover | null;
  onClose: () => void;
  actionsDisabled?: boolean;
};

/** The Account owner hands ownership to a Co-owner at once, becoming a Co-owner themselves. */
export const HandOwnershipOverDialog = ({ handover, onClose, actionsDisabled }: HandOwnershipOverDialogProps) => {
  const { t } = usePlanningTranslations();
  const showWriteError = useBudgetWriteErrorToast();
  const { mutateAsync, isPending } = useTransferBudgetAccountOwnershipMutation();
  const names = { name: handover?.account.name, member: handover?.member.username };

  const confirm = async ({ account, member }: BudgetHandover) => {
    try {
      await mutateAsync({ accountId: account.id, memberId: member.uid });
      onClose();
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void confirm({ account, member }),
          fallbackKey: "toasts.budget.ownershipTransferError",
        });
      }
    }
  };

  return (
    <Dialog open={handover !== null} onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent showCloseButton={!isPending}>
        <DialogHeader>
          <DialogTitle>{t("budget.members.handover.title", names)}</DialogTitle>
          <DialogDescription>{t("budget.members.handover.description", names)}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
            {t("budget.actions.cancel")}
          </Button>
          <Button
            type="button"
            isBusy={isPending}
            disabled={actionsDisabled}
            onClick={() => handover && void confirm(handover)}
          >
            {t("budget.members.handover.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
