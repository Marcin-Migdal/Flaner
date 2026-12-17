import {
  Avatar,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
  ListItem,
  LoadingFallback,
} from "@flaner/ui-components";
import { useState } from "react";
import {
  MAX_BUDGET_ACCOUNT_MEMBERS,
  PUBLIC_KEY_CHANGED_ERROR,
  type BudgetAccount,
  type BudgetPerson,
} from "../../../../api/budget";
import { useInviteToBudgetAccountMutation } from "../../../../hooks/api/mutation";
import { useGetBudgetInviteCandidatesQuery } from "../../../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../../../hooks/useBudgetWriteErrorToast";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { KeyChangeWarningDialog } from "../KeyChangeWarningDialog";
import { inviteToBudgetAccountDialogStyles as styles } from "./InviteToBudgetAccountDialog.styles";

export type InviteToBudgetAccountDialogProps = {
  /** The account to invite to; the dialog is open while it is set. */
  account: BudgetAccount | null;
  onClose: () => void;
  actionsDisabled?: boolean;
};

/**
 * Invite a friend: the user's friends, each with Invite or why they cannot be invited. A friend whose key changed
 * since the last share gets the Key change warning first; trusting the new key sends the invitation.
 */
export const InviteToBudgetAccountDialog = ({ account, onClose, actionsDisabled }: InviteToBudgetAccountDialogProps) => {
  const { t } = usePlanningTranslations();
  const showWriteError = useBudgetWriteErrorToast();
  const candidates = useGetBudgetInviteCandidatesQuery(account?.id ?? null);
  const { mutateAsync: invite, isPending } = useInviteToBudgetAccountMutation();
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [keyChanged, setKeyChanged] = useState<BudgetPerson | null>(null);

  const send = async (accountId: string, friend: BudgetPerson, trustedFingerprint?: string) => {
    setInvitingId(friend.uid);
    try {
      await invite({ accountId, inviteeId: friend.uid, trustedFingerprint });
      setKeyChanged(null);
      onClose();
    } catch (error) {
      if (error instanceof Error && error.message === PUBLIC_KEY_CHANGED_ERROR) {
        setKeyChanged(friend);
      } else if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void send(accountId, friend, trustedFingerprint),
          fallbackKey: "toasts.budget.invitationError",
        });
      }
    } finally {
      setInvitingId(null);
    }
  };

  const renderBody = (target: BudgetAccount) => {
    // No text: the spinner alone takes about one friend row, so the dialog keeps its height when the list arrives
    if (candidates.isPending) return <LoadingFallback text={false} className={styles.loading} />;
    if (candidates.isError) return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
    if (candidates.data.length === 0) return <p className={styles.hint}>{t("budget.members.invite.noFriends")}</p>;

    return (
      <ul className={styles.list}>
        {candidates.data.map((friend) => (
          <ListItem
            key={friend.uid}
            asChild
            variant="plain"
            className={friend.blocked ? styles.blocked : undefined}
            leading={<Avatar className={styles.avatar} name={friend.username} src={friend.avatarUrl} />}
            title={friend.username}
            description={
              friend.blocked && (
                <span className={styles.blockedReason}>
                  {t(`budget.members.invite.blocked.${friend.blocked}`, { name: target.name, max: MAX_BUDGET_ACCOUNT_MEMBERS })}
                </span>
              )
            }
            trailing={
              !friend.blocked && (
                <Button
                  size="sm"
                  variant="brand"
                  isBusy={invitingId === friend.uid}
                  disabled={actionsDisabled || isPending}
                  onClick={() => void send(target.id, friend)}
                >
                  {t("budget.members.invite.send")}
                </Button>
              )
            }
          >
            <li />
          </ListItem>
        ))}
      </ul>
    );
  };

  return (
    <Dialog open={account !== null} onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent showCloseButton={!isPending}>
        <DialogHeader>
          <DialogTitle>{t("budget.members.invite.title", { name: account?.name })}</DialogTitle>
          <DialogDescription>{t("budget.members.invite.description")}</DialogDescription>
        </DialogHeader>
        {account && renderBody(account)}
        <p className={styles.hint}>{t("budget.members.invite.currencyNote")}</p>
        <KeyChangeWarningDialog
          friend={keyChanged}
          isBusy={isPending}
          onCancel={() => setKeyChanged(null)}
          onConfirm={(fingerprint) => account && keyChanged && void send(account.id, keyChanged, fingerprint)}
        />
      </DialogContent>
    </Dialog>
  );
};
