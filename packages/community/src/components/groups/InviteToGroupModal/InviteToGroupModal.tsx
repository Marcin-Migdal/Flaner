import { useAuth } from "@flaner/shared/context";
import { useDebounce } from "@flaner/shared/hooks";
import { Avatar, Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, IconTextField } from "@flaner/ui-components";
import { Check, Clock, Loader2, Search, UserPlus } from "lucide-react";
import { useState } from "react";
import { useCommunityTranslations } from "../../../hooks/useCommunityTranslations";
import { useGetFriendsListRealtimeQuery, useGetGroupMembersQuery, useGetGroupPendingInvitationsQuery, useGetUsersRealtimeQuery, useInviteUserToGroupMutation, useSearchUsersQuery } from "../../../hooks";

export function InviteToGroupModal({
  groupId,
  groupName,
  groupAvatarUrl,
  open,
  onOpenChange,
}: {
  groupId: string;
  groupName: string;
  groupAvatarUrl?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useCommunityTranslations();
  const { user } = useAuth();
  
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebounce(searchQuery, 300);
  const [invitingId, setInvitingId] = useState<string | null>(null);

  const { data: friendships = [], isLoading: friendshipsLoading } = useGetFriendsListRealtimeQuery();
  // Live profiles; a deleted account has none, so it is not offered
  const { data: friends = [], isLoading: profilesLoading } = useGetUsersRealtimeQuery(friendships.map((f) => f.uid));
  const friendsLoading = friendshipsLoading || profilesLoading;
  const { data: searchResults = [], isLoading: usersSearching } = useSearchUsersQuery(debouncedSearch);
  const { data: members = [], isLoading: membersLoading } = useGetGroupMembersQuery(groupId);
  const { data: pendingInvitations = [], isLoading: invitationsLoading } = useGetGroupPendingInvitationsQuery(groupId);
  
  const inviteMutation = useInviteUserToGroupMutation();

  const isSearching = !!debouncedSearch.trim();
  const displayedUsers = isSearching ? searchResults : friends;
  const isLoading = isSearching
    ? usersSearching || membersLoading || invitationsLoading
    : friendsLoading || membersLoading || invitationsLoading;

  const handleInvite = async (targetUserId: string) => {
    if (!user || invitingId) return;
    setInvitingId(targetUserId);
    try {
      await inviteMutation.mutateAsync({
        groupId,
        groupName,
        groupAvatarUrl,
        userId: targetUserId,
        invitedByUserId: user.uid,
      });
    } catch {
      // Handled globally
    } finally {
      setInvitingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3.5">
            <div className="size-11 rounded-2xl bg-brand-subtle border border-brand/20 flex items-center justify-center text-brand-text shrink-0">
              <UserPlus className="size-5" />
            </div>
            <div>
              <DialogTitle className="text-xl font-extrabold font-heading tracking-tight text-foreground">
                {t("inviteToGroup.title")}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                {t("inviteToGroup.desc")}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <IconTextField
          type="search"
          size="lg"
          alwaysOpen
          icon={<Search aria-hidden="true" />}
          aria-label={t("inviteToGroup.search")}
          placeholder={t("inviteToGroup.search")}
          isClearable
          onClear={() => setSearchQuery("")}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />

        <div className="-mx-4 space-y-2 border-t px-2 pt-3">
          {isLoading ? (
            <div className="flex justify-center items-center py-12 text-muted-foreground text-sm gap-2.5 font-medium">
              <Loader2 className="size-5 animate-spin text-brand-text" />
              <span>{t("inviteToGroup.loading")}</span>
            </div>
          ) : displayedUsers.length > 0 ? (
            displayedUsers.map((targetUser) => {
              const isMember = members.some((m) => m.userId === targetUser.uid);
              const isInvited = pendingInvitations.some((i) => i.userId === targetUser.uid);
              const isCurrentlyInviting = invitingId === targetUser.uid;

              return (
                <div key={targetUser.uid} className="flex items-center justify-between gap-3 p-2 rounded-xl hover:bg-card transition-colors group">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      variant="brand"
                      name={targetUser.username ?? ""}
                      className="size-10 shrink-0 border border-border/60 shadow-sm text-sm"
                    />
                    <div className="flex min-w-0 flex-col">
                      <span title={targetUser.username} className="truncate font-semibold text-sm text-foreground group-hover:text-brand-text transition-colors">
                        {targetUser.username}
                      </span>
                    </div>
                  </div>

                  <Button
                    size="sm"
                    variant={isMember || isInvited ? "secondary" : "brand"}
                    disabled={isMember || isInvited || !!invitingId}
                    onClick={() => handleInvite(targetUser.uid)}
                    className="shrink-0 rounded-full px-4 h-8 text-xs font-semibold shadow-sm"
                  >
                    {isCurrentlyInviting ? (
                      <>
                        <Loader2 className="size-3 animate-spin" />
                        <span>{t("inviteToGroup.sending")}</span>
                      </>
                    ) : isMember ? (
                      <>
                        <Check className="size-3 text-muted-foreground" />
                        <span>{t("inviteToGroup.alreadyMember")}</span>
                      </>
                    ) : isInvited ? (
                      <>
                        <Clock className="size-3 text-warning-text" />
                        <span>{t("inviteToGroup.invitedBtn")}</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="size-3" />
                        <span>{t("inviteToGroup.inviteBtn")}</span>
                      </>
                    )}
                  </Button>
                </div>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <div className="size-14 rounded-3xl bg-card border flex items-center justify-center text-muted-foreground mb-3 shadow-sm">
                <Search className="size-6 text-muted-foreground/50" />
              </div>
              <h4 className="text-sm font-semibold text-foreground mb-1">
                {t("inviteToGroup.emptyTitle")}
              </h4>
              <p className="text-xs text-muted-foreground max-w-[220px]">
                {t("inviteToGroup.empty")}
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

