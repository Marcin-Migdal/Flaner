import type { AppNotification, NotificationAnswers } from "@flaner/shared/api";
import { acceptGroupInvitation, rejectGroupInvitation } from "./api/groups";
import { acceptFriendRequest, rejectFriendRequest } from "./api/users";

const senderOf = ({ senderUid, senderUsername, senderAvatarUrl }: AppNotification) => ({
  uid: senderUid,
  username: senderUsername,
  avatarUrl: senderAvatarUrl,
});

const groupOf = ({ groupId }: AppNotification) => {
  if (!groupId) throw new Error("A group invitation notification without a groupId");
  return groupId;
};

/** Invitations answered from the notifications list (loaded by core through the `./notificationAnswers` expose). */
export const notificationAnswers: NotificationAnswers = {
  friend_request: {
    accept: (notification, me) => acceptFriendRequest(senderOf(notification), me),
    decline: (notification, me) => rejectFriendRequest(senderOf(notification), me),
  },
  group_invitation: {
    accept: (notification, me) => acceptGroupInvitation(groupOf(notification), me.uid),
    decline: (notification, me) => rejectGroupInvitation(groupOf(notification), me.uid),
  },
};
