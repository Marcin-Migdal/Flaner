import { useAuth } from "@flaner/shared/context";
import {
  Avatar,
  Button,
  ConfirmationPopup,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  IconTextField,
  OverflowTooltip,
  Select,
} from "@flaner/ui-components";
import { Crown, MoreVertical, Search, UserMinus } from "lucide-react";
import { useState } from "react";
import { GROUP_ROLE_PRIORITY, type GroupAuthorization, type GroupMember, type GroupRole } from "../../../api/groups";
import {
  useGetUsersQuery,
  useRemoveGroupMemberMutation,
  useTransferGroupOwnershipMutation,
  useUpdateGroupMemberRoleMutation,
} from "../../../hooks";
import { useCommunityTranslations } from "../../../hooks/useCommunityTranslations";
import { filterGroupPeople, toGroupPeople, type GroupPerson } from "../../../utils/groupPeople";
import { manageGroupMembersListStyles as styles } from "./ManageGroupMembersList.styles";

type ManageGroupMembersListProps = {
  groupId: string;
  members: GroupMember[];
  auth: GroupAuthorization;
};

/** "People" tab of the manage sheet: a role select and ⋮ (remove, hand over ownership) for everyone the user may manage. */
export function ManageGroupMembersList({ groupId, members, auth }: ManageGroupMembersListProps) {
  const { t } = useCommunityTranslations();
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [confirmTransferUserId, setConfirmTransferUserId] = useState<string | null>(null);
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<string | null>(null);

  const { data: profiles, isLoading } = useGetUsersQuery(members.map((m) => m.userId));
  const updateRoleMutation = useUpdateGroupMemberRoleMutation();
  const transferOwnershipMutation = useTransferGroupOwnershipMutation();
  const removeMemberMutation = useRemoveGroupMemberMutation();

  const people = filterGroupPeople(toGroupPeople(members, profiles), query);
  const roleLabel = (role: GroupRole) => t(`manageGroupSheet.role_${role}`);

  const handleTransferOwnership = async () => {
    /* v8 ignore next */
    if (!user || !confirmTransferUserId) return;
    try {
      await transferOwnershipMutation.mutateAsync({ groupId, currentOwnerId: user.uid, newOwnerId: confirmTransferUserId });
      setConfirmTransferUserId(null);
    } catch {
      // Handled globally
    }
  };

  const handleRemoveMember = async () => {
    /* v8 ignore next */
    if (!confirmRemoveUserId) return;
    try {
      await removeMemberMutation.mutateAsync({ groupId, userId: confirmRemoveUserId });
      setConfirmRemoveUserId(null);
    } catch {
      // Handled globally
    }
  };

  const renderRow = ({ member, name, avatarUrl }: GroupPerson) => {
    const canManage = auth.canManageMember(member);
    const canTransfer = auth.canTransferOwnership(member);
    // The member's role first among the ones the user may give, highest first
    const roleOptions = [member.role, ...auth.getAssignableRoles(member)]
      .sort((a, b) => GROUP_ROLE_PRIORITY[b] - GROUP_ROLE_PRIORITY[a])
      .map((role) => ({ value: role, label: roleLabel(role) }));

    return (
      <li key={member.userId} className={styles.row}>
        <Avatar name={name} src={avatarUrl} className="size-10 shrink-0 text-sm" />
        <span className={styles.body}>
          <span className={styles.nameLine}>
            <OverflowTooltip content={name}>
              <span className={styles.name}>{name}</span>
            </OverflowTooltip>
            {member.userId === user?.uid && <span className={styles.you}>{t("groupDetails.you")}</span>}
          </span>
          {!canManage && <span className={styles.caption}>{roleLabel(member.role)}</span>}
        </span>

        {canManage && (
          <Select
            aria-label={t("manageGroupSheet.roleOf", { name })}
            containerClassName={styles.roleSelect}
            options={roleOptions}
            value={roleOptions.find((o) => o.value === member.role)}
            isSearchable={false}
            disabled={updateRoleMutation.isPending}
            onChange={(option) => {
              const role = option && roleOptions.find((o) => o.value === option.value)?.value;
              if (role && role !== member.role && role !== "owner") {
                updateRoleMutation.mutate({ groupId, userId: member.userId, role });
              }
            }}
          />
        )}

        {(canManage || canTransfer) && (
          <span className={styles.menuSlot}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={t("manageGroupSheet.moreFor", { name })}>
                  <MoreVertical aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {canTransfer && (
                  <DropdownMenuItem onClick={() => setConfirmTransferUserId(member.userId)}>
                    <Crown aria-hidden="true" />
                    {t("manageGroupSheet.transferOwnership")}
                  </DropdownMenuItem>
                )}
                {canManage && (
                  <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setConfirmRemoveUserId(member.userId)}>
                    <UserMinus aria-hidden="true" />
                    {t("manageGroupSheet.removeMember")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        )}
      </li>
    );
  };

  return (
    <div className={styles.root}>
      <IconTextField
        type="search"
        size="xl"
        alwaysOpen
        isClearable
        icon={<Search aria-hidden="true" />}
        aria-label={t("groupDetails.searchMember")}
        placeholder={t("groupDetails.searchMember")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onClear={() => setQuery("")}
      />

      {isLoading ? (
        <p className="py-4 text-center text-muted-foreground">{t("groupDetails.loading")}</p>
      ) : people.length === 0 ? (
        <EmptyState
          className={styles.card}
          icon={<Search />}
          title={t("manageGroupSheet.noMatchTitle")}
          description={t("manageGroupSheet.noMatchDesc")}
        />
      ) : (
        <>
          <div className={styles.card}>
            <ul className={styles.list}>{people.map(renderRow)}</ul>
          </div>
          <p className={styles.hint}>{t(auth.isOwner ? "manageGroupSheet.menuHintOwner" : "manageGroupSheet.menuHint")}</p>
        </>
      )}

      <ConfirmationPopup
        open={!!confirmTransferUserId}
        onOpenChange={(open) => !open && setConfirmTransferUserId(null)}
        title={t("manageGroupSheet.transferConfirmTitle")}
        description={t("manageGroupSheet.transferConfirmDesc")}
        confirmLabel={t("manageGroupSheet.transferConfirmBtn")}
        cancelLabel={t("groupDetails.cancelBtn")}
        variant="destructive"
        isConfirming={transferOwnershipMutation.isPending}
        onConfirm={handleTransferOwnership}
      />

      <ConfirmationPopup
        open={!!confirmRemoveUserId}
        onOpenChange={(open) => !open && setConfirmRemoveUserId(null)}
        title={t("manageGroupSheet.removeConfirmTitle")}
        description={t("manageGroupSheet.removeConfirmDesc")}
        confirmLabel={t("manageGroupSheet.removeConfirmBtn")}
        cancelLabel={t("groupDetails.cancelBtn")}
        variant="destructive"
        isConfirming={removeMemberMutation.isPending}
        onConfirm={handleRemoveMember}
      />
    </div>
  );
}
