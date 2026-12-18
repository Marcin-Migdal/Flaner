import { createMockNotification } from "@flaner/test-utils";
import { acceptGroupInvitation, rejectGroupInvitation } from "./api/groups";
import { acceptFriendRequest, rejectFriendRequest } from "./api/users";
import { notificationAnswers } from "./notificationAnswers";

vi.mock("./api/groups", () => ({ acceptGroupInvitation: vi.fn(), rejectGroupInvitation: vi.fn() }));
vi.mock("./api/users", () => ({ acceptFriendRequest: vi.fn(), rejectFriendRequest: vi.fn() }));

const me = { uid: "me", username: "marta", avatarUrl: "" };

describe("community notification answers", () => {
  it("answers a friend request as its receiver", async () => {
    const notification = createMockNotification({
      type: "friend_request",
      senderUid: "u-2",
      senderUsername: "kasia_m",
      senderAvatarUrl: "a.png",
    });
    const sender = { uid: "u-2", username: "kasia_m", avatarUrl: "a.png" };

    await notificationAnswers.friend_request?.accept(notification, me);
    await notificationAnswers.friend_request?.decline(notification, me);

    expect(acceptFriendRequest).toHaveBeenCalledWith(sender, me);
    expect(rejectFriendRequest).toHaveBeenCalledWith(sender, me);
  });

  it("answers a group invitation for the signed-in user", async () => {
    const notification = createMockNotification({ type: "group_invitation", groupId: "g-1" });

    await notificationAnswers.group_invitation?.accept(notification, me);
    await notificationAnswers.group_invitation?.decline(notification, me);

    expect(acceptGroupInvitation).toHaveBeenCalledWith("g-1", "me");
    expect(rejectGroupInvitation).toHaveBeenCalledWith("g-1", "me");
  });

  it("refuses a group invitation without its group", () => {
    const notification = createMockNotification({ type: "group_invitation", groupId: undefined });

    expect(() => notificationAnswers.group_invitation?.accept(notification, me)).toThrow();
  });
});
