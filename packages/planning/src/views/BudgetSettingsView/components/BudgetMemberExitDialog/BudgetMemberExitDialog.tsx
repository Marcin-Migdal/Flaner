import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@flaner/ui-components";
import type { BudgetAccount, BudgetPerson } from "../../../../api/budget";
import { useLeaveBudgetAccountMutation, useRemoveBudgetAccountMemberMutation } from "../../../../hooks/api/mutation";
import { useBudgetWriteErrorToast } from "../../../../hooks/useBudgetWriteErrorToast";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";

/** Who goes: the user themselves (leave) or, for the Account owner, a Co-owner (`member`, remove). */
export type BudgetMemberExit = { account: BudgetAccount; member?: BudgetPerson };

export type BudgetMemberExitDialogProps = {
  /** The dialog is open while it is set. */
  exit: BudgetMemberExit | null;
  onClose: () => void;
  /** After the user left: the account is no longer theirs. */
  onLeft: () => void;
  actionsDisabled?: boolean;
};

/** Leave a shared account (Co-owner) or remove a Co-owner (owner), with the "you keep nothing" warning. */
export const BudgetMemberExitDialog = ({ exit, onClose, onLeft, actionsDisabled }: BudgetMemberExitDialogProps) => {
  const { t } = usePlanningTranslations();
  const showWriteError = useBudgetWriteErrorToast();
  const leave = useLeaveBudgetAccountMutation();
  const remove = useRemoveBudgetAccountMemberMutation();
  const isPending = leave.isPending || remove.isPending;
  const mode = exit?.member ? "remove" : "leave";
  const names = { name: exit?.account.name, member: exit?.member?.username };

  const confirm = async ({ account, member }: BudgetMemberExit) => {
    try {
      if (member) {
        await remove.mutateAsync({ accountId: account.id, memberId: member.uid });
        onClose();
      } else {
        await leave.mutateAsync(account.id);
        onLeft();
      }
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void confirm({ account, member }),
          fallbackKey: member ? "toasts.budget.removeMemberError" : "toasts.budget.leaveError",
        });
      }
    }
  };

  return (
    <Dialog open={exit !== null} onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent showCloseButton={!isPending}>
        <DialogHeader>
          <DialogTitle>{t(`budget.members.exit.${mode}Title`, names)}</DialogTitle>
          <DialogDescription>{t(`budget.members.exit.${mode}Description`, names)}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
            {t("budget.actions.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            isBusy={isPending}
            disabled={actionsDisabled}
            onClick={() => exit && void confirm(exit)}
          >
            {t(`budget.members.exit.${mode}Confirm`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
