import { useAuth } from "@flaner/shared/context";
import { useIsMobile } from "@flaner/shared/hooks";
import {
  Avatar,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  ListItem,
  LoadingFallback,
  Sheet,
  SidePanel,
} from "@flaner/ui-components";
import { Crown, LogOut, MoreHorizontal, ShieldCheck, UserMinus, UserPlus } from "lucide-react";
import { useState } from "react";
import { OverflowTooltip } from "../../../../components/OverflowTooltip";
import { MAX_BUDGET_ACCOUNT_MEMBERS, type BudgetAccount, type BudgetPerson } from "../../../../api/budget";
import { useCancelBudgetInvitationMutation } from "../../../../hooks/api/mutation";
import { useGetBudgetAccountMembersQuery } from "../../../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../../../hooks/useBudgetWriteErrorToast";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { BudgetMemberExitDialog, type BudgetMemberExit } from "../BudgetMemberExitDialog";
import { HandOwnershipOverDialog, type BudgetHandover } from "../HandOwnershipOverDialog";
import { InviteToBudgetAccountDialog } from "../InviteToBudgetAccountDialog";
import { SafetyCodeDialog } from "../SafetyCodeDialog";
import { budgetAccountMembersPanelStyles as styles } from "./BudgetAccountMembersPanel.styles";

export type BudgetAccountMembersPanelProps = {
  /** The account whose members are shown; the panel is open while it is set. */
  account: BudgetAccount | null;
  onClose: () => void;
  actionsDisabled?: boolean;
};

/**
 * Members of an account (side panel, bottom sheet on phone): the members with their role and the pending invitations.
 * Any member compares the Safety code with another member; the Account owner invites friends, cancels invitations,
 * removes Co-owners and hands ownership to one; a Co-owner leaves (the owner only after handing ownership over).
 */
export const BudgetAccountMembersPanel = ({ account, onClose, actionsDisabled }: BudgetAccountMembersPanelProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const showWriteError = useBudgetWriteErrorToast();
  const members = useGetBudgetAccountMembersQuery(account?.id ?? null);
  const { mutateAsync: cancelInvitation } = useCancelBudgetInvitationMutation();
  const [inviting, setInviting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [comparing, setComparing] = useState<BudgetPerson | null>(null);
  const [exit, setExit] = useState<BudgetMemberExit | null>(null);
  const [handover, setHandover] = useState<BudgetHandover | null>(null);

  const cancel = async (accountId: string, inviteeId: string) => {
    setCancellingId(inviteeId);
    try {
      await cancelInvitation({ accountId, inviteeId });
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void cancel(accountId, inviteeId),
          fallbackKey: "toasts.budget.invitationCancelError",
        });
      }
    } finally {
      setCancellingId(null);
    }
  };

  const nameOf = ({ uid, username }: BudgetPerson) =>
    uid === user?.uid ? t("budget.members.you", { name: username }) : username;

  const avatarOf = ({ username, avatarUrl }: BudgetPerson) => (
    <Avatar className={styles.avatar} name={username} src={avatarUrl} />
  );

  const renderBody = (target: BudgetAccount) => {
    if (members.isPending) return <LoadingFallback className={styles.loading} />;
    if (members.isError) return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;

    const { ownerId, members: current, invitations } = members.data;
    const isOwner = ownerId === user?.uid;
    const taken = current.length + invitations.length;

    return (
      <div className={styles.body}>
        <p className={styles.note}>{t("budget.members.sharedNote")}</p>
        <ul className={styles.list} aria-label={t("budget.members.listLabel")}>
          {current.map((member) => (
            <ListItem
              key={member.uid}
              asChild
              variant="plain"
              leading={avatarOf(member)}
              title={
                <span className={styles.nameLine}>
                  <OverflowTooltip content={nameOf(member)}>
                    <span className={styles.name}>{nameOf(member)}</span>
                  </OverflowTooltip>
                  {member.uid === ownerId ? (
                    <Badge variant="brand">{t("budget.members.roles.owner")}</Badge>
                  ) : (
                    <Badge variant="neutral">{t("budget.members.roles.coOwner")}</Badge>
                  )}
                </span>
              }
              trailing={
                member.uid !== user?.uid && (
                  <span className={styles.actions}>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t("budget.members.compareCodesWith", { name: member.username })}
                      onClick={() => setComparing(member)}
                    >
                      <ShieldCheck aria-hidden="true" />
                      {t(isMobile ? "budget.members.compareCodesShort" : "budget.members.compareCodes")}
                    </Button>
                    {isOwner && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={actionsDisabled}
                            aria-label={t("budget.members.actionsFor", { name: member.username })}
                          >
                            <MoreHorizontal aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            aria-label={t("budget.members.makeOwnerFor", { name: member.username })}
                            onClick={() => setHandover({ account: target, member })}
                          >
                            <Crown aria-hidden="true" />
                            {t("budget.members.makeOwner")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className={styles.destructiveItem}
                            aria-label={t("budget.members.removeFor", { name: member.username })}
                            onClick={() => setExit({ account: target, member })}
                          >
                            <UserMinus aria-hidden="true" />
                            {t("budget.members.remove")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </span>
                )
              }
            >
              <li />
            </ListItem>
          ))}
          {invitations.map((invitation) => (
            <ListItem
              key={invitation.uid}
              asChild
              variant="plain"
              leading={avatarOf(invitation)}
              title={
                <span className={styles.nameLine}>
                  <OverflowTooltip content={invitation.username}>
                    <span className={styles.name}>{invitation.username}</span>
                  </OverflowTooltip>
                  <Badge variant="warning">{t("budget.members.roles.invited")}</Badge>
                </span>
              }
              description={t("budget.members.invitedOn", {
                date: new Date(invitation.createdAt).toLocaleDateString(i18n.language),
              })}
              trailing={
                isOwner && (
                  <Button
                    variant="ghost"
                    size="sm"
                    isBusy={cancellingId === invitation.uid}
                    disabled={actionsDisabled || cancellingId !== null}
                    aria-label={t("budget.members.cancelInvitationFor", { name: invitation.username })}
                    onClick={() => void cancel(target.id, invitation.uid)}
                  >
                    {t("budget.members.cancelInvitation")}
                  </Button>
                )
              }
            >
              <li />
            </ListItem>
          ))}
        </ul>
        <div className={styles.footer}>
          {isOwner && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setInviting(true)}
              disabled={actionsDisabled || taken >= MAX_BUDGET_ACCOUNT_MEMBERS}
            >
              <UserPlus aria-hidden="true" />
              {t("budget.members.invite.action")}
            </Button>
          )}
          <p className={styles.note}>
            {t(taken >= MAX_BUDGET_ACCOUNT_MEMBERS ? "budget.members.placesFull" : "budget.members.places", {
              count: taken,
              max: MAX_BUDGET_ACCOUNT_MEMBERS,
            })}
          </p>
          {isOwner && current.length > 1 && <p className={styles.note}>{t("budget.members.leaveAfterHandover")}</p>}
          {!isOwner && (
            <>
              <p className={styles.note}>
                {t("budget.members.ownerManages", {
                  name: current.find(({ uid }) => uid === ownerId)?.username ?? "",
                })}
              </p>
              <Button variant="outline" disabled={actionsDisabled} onClick={() => setExit({ account: target })}>
                <LogOut aria-hidden="true" />
                {t("budget.members.leave")}
              </Button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <Sheet open={account !== null} onOpenChange={(open) => !open && onClose()}>
        {account && (
          <SidePanel
            side={isMobile ? "bottom" : "right"}
            title={account.name}
            description={
              account.shared
                ? t("budget.members.sharedSubtitle", { currency: account.defaultCurrency })
                : account.defaultCurrency
            }
          >
            {renderBody(account)}
          </SidePanel>
        )}
      </Sheet>
      <InviteToBudgetAccountDialog
        account={inviting ? account : null}
        onClose={() => setInviting(false)}
        actionsDisabled={actionsDisabled}
      />
      <SafetyCodeDialog member={comparing} onClose={() => setComparing(null)} />
      <HandOwnershipOverDialog handover={handover} onClose={() => setHandover(null)} actionsDisabled={actionsDisabled} />
      <BudgetMemberExitDialog
        exit={exit}
        onClose={() => setExit(null)}
        onLeft={() => {
          setExit(null);
          onClose();
        }}
        actionsDisabled={actionsDisabled}
      />
    </>
  );
};
