import { useAuth } from "@flaner/shared/context";
import {
  Avatar,
  Button,
  ConfirmationPopup,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@flaner/ui-components";
import { ArrowLeft, Globe, Link2, Loader2, Lock, LogOut, MoreHorizontal, UserCheck, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { getGroupAuthorization } from "../../../api/groups";
import { InviteToGroupModal } from "../../../components/groups/InviteToGroupModal";
import { ManageGroupSheet } from "../../../components/groups/ManageGroupSheet";
import { GroupMembersSection } from "../../../components/groups/GroupMembersSection";
import { JoinRequestsPanel } from "../../../components/groups/JoinRequestsPanel";
import {
  useAddGroupMemberMutation,
  useGetGroupMembersQuery,
  useGetGroupQuery,
  useGetUserGroupRequestQuery,
  useGetUserGroupsQuery,
  useRemoveGroupMemberMutation,
  useRequestJoinGroupMutation,
} from "../../../hooks";
import { useCommunityTranslations } from "../../../hooks/useCommunityTranslations";
import { groupDetailsViewStyles } from "./GroupDetailsView.styles";

export function GroupDetailsView() {
  const { t } = useCommunityTranslations();
  const { groupId } = useParams<{ groupId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);

  // isPending, not isLoading: the query is disabled until auth restores the user, and a disabled query reports isLoading=false.
  const { data: userGroups = [], isPending: userGroupsLoading } = useGetUserGroupsQuery();
  const isMemberOfGroup = userGroups.some((g) => g.id === groupId);

  // isError comes from the realtime listener (permission-denied after losing access, e.g. removed from a private group)
  const { data: group, isLoading: groupLoading, isError: groupAccessLost } = useGetGroupQuery(groupId || "");
  // Only members can read the member list (rules M1): its listener failing means the user was just removed,
  // usually before the memberships listener reports it.
  const { data: members = [], isLoading: membersLoading, isError: membersAccessLost } = useGetGroupMembersQuery(
    groupId || "",
    { enabled: isMemberOfGroup },
  );
  const isMember = isMemberOfGroup && !membersAccessLost;

  // We check if the current user has a pending request for this group
  const { data: userRequest } = useGetUserGroupRequestQuery(groupId || "");

  const { mutateAsync: joinGroup, isPending: isJoining } = useAddGroupMemberMutation();
  const { mutateAsync: requestJoin, isPending: isRequesting } = useRequestJoinGroupMutation();
  const { mutateAsync: leaveGroup, isPending: isLeaving } = useRemoveGroupMemberMutation({
    meta: {
      successMessageKey: "community:toasts.groupDetails.leaveSuccess",
      errorMessageKey: "community:toasts.groupDetails.leaveError",
    },
  });

  // Membership unknown until the user's groups load; deciding earlier flashes "Access Denied" for members.
  if (groupLoading || userGroupsLoading || (isMember && membersLoading)) return <div className="p-8 text-center">{t("groupDetails.loading")}</div>;
  if (!group && !groupAccessLost) return <div className="p-8 text-center text-destructive">{t("groupDetails.notFound")}</div>;

  // State 2.3: Edge case - navigating to a private group without being a member, or losing access while on it
  if (!group || groupAccessLost || (!isMember && group.type === "private")) {
    return (
      <div className={groupDetailsViewStyles.root}>
        <div className={groupDetailsViewStyles.backButtonContainer}>
          <Button variant="ghost" size="icon" onClick={() => navigate("/community/groups")} className="rounded-full">
            <ArrowLeft className="size-5" />
          </Button>
          <span className="text-sm font-medium text-muted-foreground">{t("groupDetails.backToList")}</span>
        </div>
        <div className="p-8 text-center text-destructive bg-destructive/10 rounded-xl border border-destructive/20 font-medium">
          {t("groupDetails.accessDenied")}
        </div>
      </div>
    );
  }

  const auth = getGroupAuthorization({ group, members, userId: user?.uid });
  const currentUserRole = auth.role;
  const hasRequested = !!userRequest;
  const canInvite = isMember && auth.canInvite;
  // Requests only exist in a public group that asks for approval
  const showRequests = isMember && auth.canManageRequests && group.type === "public" && group.requiresApproval;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success(t("toasts.groupDetails.copySuccess"));
  };

  const handleJoin = async () => {
    if (!user) return;
    try {
      // Members and the user's groups are listener-backed: the new membership arrives by itself
      await joinGroup({ groupId: group.id, userId: user.uid });
    } catch {
      // Handled globally
    }
  };

  const handleRequestJoin = async () => {
    if (!user) return;
    try {
      await requestJoin(group.id);
    } catch {
      // Handled globally
    }
  };

  const handleLeaveGroup = async () => {
    if (!user) return;
    try {
      await leaveGroup({ groupId: group.id, userId: user.uid });
      setIsLeaveConfirmOpen(false);

      navigate("/community/groups");
    } catch {
      // Handled globally
    }
  };

  const renderRestrictedActions = () => {
    if (group.requiresApproval) {
      if (hasRequested) {
        return (
          <Button variant="outline" disabled className={groupDetailsViewStyles.actionButton}>
            {t("groupDetails.requestPending")}
          </Button>
        );
      }
      return (
        <Button
          className={groupDetailsViewStyles.actionButton}
          onClick={handleRequestJoin}
          disabled={isRequesting}
        >
          {isRequesting ? <Loader2 className="size-4 animate-spin" /> : null}
          {t("groupDetails.requestToJoin")}
        </Button>
      );
    }

    // Public group, no approval required
    return (
      <Button className={groupDetailsViewStyles.actionButton} onClick={handleJoin} disabled={isJoining}>
        {isJoining ? <Loader2 className="size-4 animate-spin" /> : null}
        {t("groupDetails.joinGroup")}
      </Button>
    );
  };

  return (
    <div className={showRequests ? groupDetailsViewStyles.rootWide : groupDetailsViewStyles.root}>
      <div className={groupDetailsViewStyles.backButtonContainer}>
        <Button variant="ghost" size="icon" onClick={() => navigate("/community/groups")} className="rounded-full">
          <ArrowLeft className="size-5" />
        </Button>
        <span className="text-sm font-medium text-muted-foreground">{t("groupDetails.backToList")}</span>
      </div>

      <div className={groupDetailsViewStyles.headerCard}>
        <div className={groupDetailsViewStyles.groupInfoWrapper}>
          <Avatar
            name={group.name}
            src={group.avatarUrl}
            className={groupDetailsViewStyles.avatar}
            fallbackClassName={groupDetailsViewStyles.avatarFallback}
          />

          <div className={groupDetailsViewStyles.infoContent}>
            <h1 className={groupDetailsViewStyles.title}>{group.name}</h1>
            {group.description && (
              <p className={groupDetailsViewStyles.description} title={group.description}>
                {group.description}
              </p>
            )}

            <div className={groupDetailsViewStyles.badgeList}>
              {/* Only members can read the member list (rules M1), so outsiders would always see 0 */}
              {isMember && (
                <span className={groupDetailsViewStyles.badge}>
                  <Users aria-hidden="true" />
                  {t("groupDetails.membersCount", { count: members.length })}
                </span>
              )}
              <span className={groupDetailsViewStyles.badge}>
                {group.type === "private" ? <Lock aria-hidden="true" /> : <Globe aria-hidden="true" />}
                {group.type === "private" ? t("groupDetails.private") : t("groupDetails.public")}
              </span>
              {group.type === "public" && group.requiresApproval && (
                <span className={groupDetailsViewStyles.badge}>
                  <UserCheck aria-hidden="true" />
                  {t("groupDetails.approvalBadge")}
                </span>
              )}
              {isMember && currentUserRole && (
                <span className={groupDetailsViewStyles.roleBadge}>{t(`manageGroupSheet.role_${currentUserRole}`)}</span>
              )}
            </div>
          </div>
        </div>

        {/* Phone: the main actions first, then the link and ⋯; desktop: the link first */}
        <div className={groupDetailsViewStyles.actionButtonsWrapper}>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon-lg"
                  className={groupDetailsViewStyles.copyButton}
                  onClick={handleCopyLink}
                  aria-label={t("groupDetails.copyLinkBtn")}
                >
                  <Link2 aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{t("groupDetails.copyLinkBtn")}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          {!isMember ? (
            renderRestrictedActions()
          ) : (
            <>
              {canInvite && (
                <Button className={groupDetailsViewStyles.actionButton} onClick={() => setIsInviteModalOpen(true)}>
                  <UserPlus aria-hidden="true" />
                  {t("groupDetails.inviteFriends")}
                </Button>
              )}
              {auth.canOpenManageSheet && (
                <ManageGroupSheet groupId={group.id} triggerClassName={groupDetailsViewStyles.actionButton} />
              )}
              {auth.canLeave && (
                <>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon-lg"
                        className={groupDetailsViewStyles.moreButton}
                        aria-label={t("groupDetails.moreOptions")}
                      >
                        <MoreHorizontal aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem
                        onClick={() => setIsLeaveConfirmOpen(true)}
                        disabled={isLeaving}
                        className="text-destructive focus:text-destructive focus:bg-destructive/10"
                      >
                        <LogOut aria-hidden="true" className="text-destructive" />
                        <span>{t("groupDetails.leaveGroup")}</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <ConfirmationPopup
                    open={isLeaveConfirmOpen}
                    onOpenChange={setIsLeaveConfirmOpen}
                    title={t("groupDetails.leaveConfirmTitle")}
                    description={t("groupDetails.leaveConfirmDesc")}
                    confirmLabel={t("groupDetails.confirmLeaveBtn")}
                    cancelLabel={t("groupDetails.cancelBtn")}
                    variant="destructive"
                    isConfirming={isLeaving}
                    onConfirm={handleLeaveGroup}
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Only members see the people; the requests sit next to them on desktop, above them on a phone */}
      {isMember && (
        <div className={showRequests ? groupDetailsViewStyles.contentWithRequests : undefined}>
          {showRequests && (
            <div className={groupDetailsViewStyles.requestsColumn}>
              <JoinRequestsPanel groupId={group.id} />
            </div>
          )}
          <GroupMembersSection members={members} />
        </div>
      )}

      {canInvite && (
        <InviteToGroupModal
          groupId={group.id}
          groupName={group.name}
          groupAvatarUrl={group.avatarUrl}
          open={isInviteModalOpen}
          onOpenChange={setIsInviteModalOpen}
        />
      )}
    </div>
  );
}

export default GroupDetailsView;
