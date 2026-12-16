import { useIsMobile } from "@flaner/shared/hooks";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Avatar,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  ListItem,
  Sheet,
  SidePanel,
} from "@flaner/ui-components";
import { Check, Info, TriangleAlert } from "lucide-react";
import { OverflowTooltip } from "../OverflowTooltip";
import { MAX_BUDGET_ACCOUNT_MEMBERS, type BudgetReceivedInvitation } from "../../api/budget";
import { useAcceptBudgetInvitationMutation, useRejectBudgetInvitationMutation } from "../../hooks/api/mutation";
import { useGetBudgetProfileQuery } from "../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../hooks/useBudgetWriteErrorToast";
import { useIsOnline } from "../../hooks/useIsOnline";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { budgetInvitationDialogStyles as styles } from "./BudgetInvitationDialog.styles";

export type BudgetInvitationDialogProps = {
  /** The invitation to review; the dialog is open while it is set. */
  invitation: BudgetReceivedInvitation | null;
  onClose: () => void;
};

/**
 * An Account invitation (dialog, bottom sheet on phone): the account, its currency, the inviter and the members, with
 * Accept / Reject. Accept is blocked when the user's main currency differs from the members'.
 */
export const BudgetInvitationDialog = ({ invitation, onClose }: BudgetInvitationDialogProps) => {
  const { t, i18n } = usePlanningTranslations();
  const isMobile = useIsMobile();
  const isOnline = useIsOnline();
  const showWriteError = useBudgetWriteErrorToast();
  const { data: profile } = useGetBudgetProfileQuery();
  const accept = useAcceptBudgetInvitationMutation();
  const reject = useRejectBudgetInvitationMutation();
  const isBusy = accept.isPending || reject.isPending;

  const answer = async (mutation: typeof accept, accountId: string) => {
    try {
      await mutation.mutateAsync(accountId);
      onClose();
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void answer(mutation, accountId),
          fallbackKey: "toasts.budget.invitationAnswerError",
        });
      }
    }
  };

  const title = t("budget.invitation.title");
  const metaOf = (target: BudgetReceivedInvitation) =>
    t("budget.invitation.meta", {
      inviter: target.inviter.username,
      name: target.name,
      date: new Date(target.createdAt).toLocaleDateString(i18n.language),
    });

  const renderBody = (target: BudgetReceivedInvitation) => {
    const ownCurrency = profile?.mainCurrency;
    const mismatch = ownCurrency !== undefined && ownCurrency !== target.mainCurrency;
    const currencyName = new Intl.DisplayNames([i18n.language], { type: "currency" }).of(target.defaultCurrency);

    return (
      <div className={styles.body}>
        <dl className={styles.facts}>
          <dt className={styles.term}>{t("budget.invitation.account")}</dt>
          <dd>{target.name}</dd>
          <dt className={styles.term}>{t("budget.invitation.currency")}</dt>
          <dd>{t("budget.invitation.currencyValue", { code: target.defaultCurrency, name: currencyName })}</dd>
          <dt className={styles.term}>{t("budget.invitation.invitedBy")}</dt>
          <dd className={styles.person}>
            <Avatar className={styles.avatar} name={target.inviter.username} src={target.inviter.avatarUrl} />
            <OverflowTooltip content={target.inviter.username}>
              <span className={styles.name}>{target.inviter.username}</span>
            </OverflowTooltip>
          </dd>
        </dl>
        <section>
          <h3 className={styles.sectionTitle}>
            {t("budget.invitation.membersNow", { count: target.members.length, max: MAX_BUDGET_ACCOUNT_MEMBERS })}
          </h3>
          <ul className={styles.list}>
            {target.members.map((member) => (
              <ListItem
                key={member.uid}
                asChild
                leading={<Avatar className={styles.memberAvatar} name={member.username} src={member.avatarUrl} />}
                title={
                  <span className={styles.nameLine}>
                    <OverflowTooltip content={member.username}>
                      <span className={styles.name}>{member.username}</span>
                    </OverflowTooltip>
                    {/* Only the Account owner invites (rules I1) */}
                    {member.uid === target.inviter.uid ? (
                      <Badge variant="brand">{t("budget.members.roles.owner")}</Badge>
                    ) : (
                      <Badge variant="neutral">{t("budget.members.roles.coOwner")}</Badge>
                    )}
                  </span>
                }
              >
                <li />
              </ListItem>
            ))}
          </ul>
        </section>
        <Alert role="status" className={styles.note}>
          <Info aria-hidden="true" />
          <AlertTitle>{t("budget.invitation.historyTitle")}</AlertTitle>
          <AlertDescription>{t("budget.invitation.historyNote")}</AlertDescription>
        </Alert>
        {mismatch && (
          <Alert role="status" className={styles.warning}>
            <TriangleAlert aria-hidden="true" />
            <AlertTitle>{t("budget.invitation.mismatchTitle")}</AlertTitle>
            <AlertDescription>
              {t("budget.invitation.mismatch", { name: target.name, currency: target.mainCurrency, own: ownCurrency })}
            </AlertDescription>
          </Alert>
        )}
        <div className={styles.actions}>
          <Button
            variant="outline"
            isBusy={reject.isPending}
            disabled={!isOnline || isBusy}
            onClick={() => void answer(reject, target.accountId)}
          >
            {t("budget.invitation.reject")}
          </Button>
          <Button
            variant="brand"
            isBusy={accept.isPending}
            disabled={!isOnline || isBusy || mismatch || !profile}
            onClick={() => void answer(accept, target.accountId)}
          >
            <Check aria-hidden="true" />
            {t("budget.invitation.accept")}
          </Button>
        </div>
      </div>
    );
  };

  const close = (open: boolean) => !open && !isBusy && onClose();

  if (isMobile) {
    return (
      <Sheet open={invitation !== null} onOpenChange={close}>
        {invitation && (
          <SidePanel side="bottom" title={title} description={metaOf(invitation)}>
            {renderBody(invitation)}
          </SidePanel>
        )}
      </Sheet>
    );
  }
  return (
    <Dialog open={invitation !== null} onOpenChange={close}>
      <DialogContent showCloseButton={!isBusy}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {invitation && <DialogDescription>{metaOf(invitation)}</DialogDescription>}
        </DialogHeader>
        {invitation && renderBody(invitation)}
      </DialogContent>
    </Dialog>
  );
};
