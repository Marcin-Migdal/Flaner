import { MFE_NAMES } from "@flaner/shared/constants";
import { useAuth } from "@flaner/shared/context";
import type { WaitingItem, WaitingItemsProps } from "@flaner/shared/types";
import { keepPreviousData } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { useEffect, useMemo } from "react";
import { acceptGroupInvitation, acceptJoinRequest, rejectGroupInvitation, rejectJoinRequest } from "../../api/groups";
import { acceptFriendRequest, rejectFriendRequest } from "../../api/users";
import {
  useGetReceivedFriendRequestRealtimeQuery,
  useGetUserGroupInvitationsQuery,
  useGetUserJoinRequestsRealtimeQuery,
  useGetUsersQuery,
} from "../../hooks";
import { useCommunityTranslations } from "../../hooks/useCommunityTranslations";

const OPTIONS = { meta: { widget: { id: "waiting", remote: MFE_NAMES.COMMUNITY } } };
const BASE = `/${MFE_NAMES.COMMUNITY}`;

/**
 * Community's part of "Waiting for you" on Start (loaded by core through the `./WaitingItems` expose): friend requests,
 * group invitations and join requests in groups where the user may accept them.
 */
export const WaitingItems = ({ onItemsChange }: WaitingItemsProps) => {
  const { t } = useCommunityTranslations();
  const { user } = useAuth();
  const friendRequests = useGetReceivedFriendRequestRealtimeQuery(OPTIONS);
  const invitations = useGetUserGroupInvitationsQuery(user?.uid, OPTIONS);
  const joinRequests = useGetUserJoinRequestsRealtimeQuery(OPTIONS);

  const people = new Set([
    ...(invitations.data ?? []).map(({ invitedByUserId }) => invitedByUserId),
    ...(joinRequests.data ?? []).map(({ userId }) => userId),
  ]);
  const uids = [...people].sort();
  const { data: profiles, isFetching } = useGetUsersQuery(uids, { ...OPTIONS, placeholderData: keepPreviousData });
  // An answered person needs no new names, so their row goes at once
  const isMissingNames = isFetching && uids.some((uid) => !profiles?.some((profile) => profile.uid === uid));

  const items = useMemo((): WaitingItem[] | undefined => {
    if (!friendRequests.data || !invitations.data || !joinRequests.data) return undefined;
    const profileOf = (uid: string) => profiles?.find((profile) => profile.uid === uid);
    const nameOf = (uid: string) => profileOf(uid)?.username || t("groupInvitations.someone");

    return [
      ...friendRequests.data.map((request): WaitingItem => {
        const sender = { uid: request.senderUid, username: request.senderUsername, avatarUrl: request.senderAvatarUrl };
        return {
          id: `friend_request_${request.senderUid}`,
          kind: "invitation",
          leading: { avatar: { name: request.senderUsername, url: request.senderAvatarUrl } },
          title: request.senderUsername,
          description: t("waitingItems.friendRequest"),
          date: request.createdAt,
          to: `${BASE}/friends#friend-requests`,
          action: {
            type: "answer",
            accept: (me) => acceptFriendRequest(sender, me),
            decline: (me) => rejectFriendRequest(sender, me),
          },
        };
      }),
      ...invitations.data.map(
        ({ groupId, groupName, invitedByUserId, invitedAt }): WaitingItem => ({
          id: `group_invitation_${groupId}`,
          kind: "invitation",
          leading: { Icon: Users },
          title: groupName,
          description: t("waitingItems.groupInvitation", { name: nameOf(invitedByUserId) }),
          date: invitedAt,
          to: `${BASE}/groups#group-invitations`,
          action: {
            type: "answer",
            accept: (me) => acceptGroupInvitation(groupId, me.uid),
            decline: (me) => rejectGroupInvitation(groupId, me.uid),
          },
        }),
      ),
      ...joinRequests.data.map(
        ({ groupId, groupName, userId, requestedAt }): WaitingItem => ({
          id: `join_request_${groupId}_${userId}`,
          kind: "invitation",
          leading: { avatar: { name: nameOf(userId), url: profileOf(userId)?.avatarUrl } },
          title: nameOf(userId),
          description: t("waitingItems.joinRequest", { group: groupName }),
          date: requestedAt,
          to: `${BASE}/groups/${groupId}`,
          action: {
            type: "answer",
            accept: (me) => acceptJoinRequest(groupId, userId, me.uid),
            decline: (me) => rejectJoinRequest(groupId, userId, me.uid),
          },
        }),
      ),
    ];
  }, [friendRequests.data, invitations.data, joinRequests.data, profiles, t]);

  useEffect(() => {
    // What was reported before stays until the names of the new people are here
    if (!isMissingNames) onItemsChange?.(items);
  }, [items, isMissingNames, onItemsChange]);

  const failed = [friendRequests, invitations, joinRequests].find(({ data, error }) => !data && error);
  if (failed) throw failed.error;

  return null;
};

export default WaitingItems;
