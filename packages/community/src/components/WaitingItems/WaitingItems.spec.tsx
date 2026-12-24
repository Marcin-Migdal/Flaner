import { act, waitFor } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getUserProfiles } from "@flaner/shared/api";
import type { UserProfile, WaitingItem } from "@flaner/shared/types";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/community.json";
import pl from "../../../public/locales/pl/community.json";
import * as groupsApi from "../../api/groups";
import * as usersApi from "../../api/users";
import { WaitingItems } from "./WaitingItems";

vi.mock("../../api/groups");
vi.mock("../../api/users");
vi.mock("@flaner/shared/api", async (importActual) => ({
  ...(await importActual<typeof import("@flaner/shared/api")>()),
  getUserProfiles: vi.fn(),
}));

const me = createMockUser({ uid: "me", username: "me.myself" });
const profile = (uid: string): UserProfile => ({ ...createMockUser({ uid, username: `name-${uid}` }), avatarUrl: `${uid}.png` });

const friendRequest: usersApi.FriendRequest = {
  id: "kasia_me",
  senderUid: "kasia",
  senderUsername: "kasia_m",
  senderAvatarUrl: "kasia.png",
  receiverUid: "me",
  receiverUsername: "me.myself",
  receiverAvatarUrl: "",
  status: "pending",
  createdAt: 30,
};
const invitation: groupsApi.GroupInvitation = {
  groupId: "g-1",
  groupName: "Board games",
  groupAvatarUrl: null,
  userId: "me",
  invitedByUserId: "anna",
  invitedAt: 20,
};
const joinRequest: groupsApi.UserJoinRequest = { groupId: "g-2", groupName: "Hikers", userId: "tomek", requestedAt: 10 };

/** What the listeners push after the first answer */
let pushJoinRequests: (requests: groupsApi.UserJoinRequest[]) => void = () => {};

class Boundary extends Component<{ children: ReactNode }, { message?: string }> {
  override state: { message?: string } = {};
  static getDerivedStateFromError = ({ message }: Error) => ({ message });
  override render() {
    return this.state.message ?? this.props.children;
  }
}

const renderItems = (lng = "en") => {
  const onItemsChange = vi.fn<(items: WaitingItem[] | undefined) => void>();
  const i18nInstance = createTestI18n({ en: { community: en }, pl: { community: pl } });
  void i18nInstance.changeLanguage(lng);
  const view = renderWithProviders(
    <Boundary>
      <WaitingItems onItemsChange={onItemsChange} />
    </Boundary>,
    { i18nInstance, user: me },
  );
  const items = () => onItemsChange.mock.lastCall?.[0];
  return { ...view, items };
};

describe("WaitingItems", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(usersApi.getReceivedFriendRequests).mockResolvedValue([friendRequest]);
    vi.mocked(usersApi.subscribeToReceivedFriendRequests).mockReturnValue(() => {});
    vi.mocked(groupsApi.getUserGroupInvitations).mockResolvedValue([invitation]);
    vi.mocked(groupsApi.subscribeToUserGroupInvitations).mockReturnValue(() => {});
    vi.mocked(groupsApi.getUserJoinRequests).mockResolvedValue([joinRequest]);
    vi.mocked(groupsApi.subscribeToUserJoinRequests).mockImplementation((_uid, onUpdate) => {
      pushJoinRequests = onUpdate;
      return () => {};
    });
    vi.mocked(getUserProfiles).mockImplementation((uids) => Promise.resolve(uids.map(profile)));
  });

  it.each([
    ["en", "Wants to be your friend", "Group invitation from name-anna", "Wants to join: Hikers"],
    ["pl", "Zaprasza Cię do znajomych", "Zaproszenie do grupy od name-anna", "Chce dołączyć do: Hikers"],
  ])("reports the three kinds with who, what about, the date and the details (%s)", async (lng, friend, group, join) => {
    const { items } = renderItems(lng);

    await waitFor(() => expect(items()).toHaveLength(3));
    expect(items()).toMatchObject([
      { kind: "invitation", title: "kasia_m", description: friend, date: 30, to: "/community/friends#friend-requests" },
      { kind: "invitation", title: "Board games", description: group, date: 20, to: "/community/groups#group-invitations" },
      { kind: "invitation", title: "name-tomek", description: join, date: 10, to: "/community/groups/g-2" },
    ]);
    expect(items()?.map(({ leading }) => "avatar" in leading && leading.avatar)).toEqual([
      { name: "kasia_m", url: "kasia.png" },
      false,
      { name: "name-tomek", url: "tomek.png" },
    ]);
  });

  it("answers each kind with the app's own write", async () => {
    const { items } = renderItems();
    await waitFor(() => expect(items()).toHaveLength(3));
    const sender = { uid: "kasia", username: "kasia_m", avatarUrl: "kasia.png" };

    for (const { action } of items() ?? []) {
      if (action.type !== "answer") throw new Error("Every kind is answered in the row");
      await action.accept(me);
      await action.decline(me);
    }

    expect(usersApi.acceptFriendRequest).toHaveBeenCalledWith(sender, me);
    expect(usersApi.rejectFriendRequest).toHaveBeenCalledWith(sender, me);
    expect(groupsApi.acceptGroupInvitation).toHaveBeenCalledWith("g-1", "me");
    expect(groupsApi.rejectGroupInvitation).toHaveBeenCalledWith("g-1", "me");
    expect(groupsApi.acceptJoinRequest).toHaveBeenCalledWith("g-2", "tomek", "me");
    expect(groupsApi.rejectJoinRequest).toHaveBeenCalledWith("g-2", "tomek", "me");
  });

  it("reports nothing until every kind has answered", async () => {
    let answer = (_requests: groupsApi.UserJoinRequest[]) => {};
    vi.mocked(groupsApi.getUserJoinRequests).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { items } = renderItems();

    await waitFor(() => expect(getUserProfiles).toHaveBeenCalled());
    expect(items()).toBeUndefined();

    await act(async () => answer([]));
    await waitFor(() => expect(items()).toHaveLength(2));
  });

  it("drops an answered request at once, and adds a new one together with its name", async () => {
    vi.mocked(groupsApi.getUserGroupInvitations).mockResolvedValue([]);
    const { items } = renderItems();
    await waitFor(() => expect(items()).toHaveLength(2));

    let sendNames = () => {};
    vi.mocked(getUserProfiles).mockImplementation(
      (uids) => new Promise((resolve) => (sendNames = () => resolve(uids.map(profile)))),
    );
    act(() => pushJoinRequests([joinRequest, { ...joinRequest, userId: "ewa" }]));
    await waitFor(() => expect(getUserProfiles).toHaveBeenLastCalledWith(["ewa", "tomek"]));
    expect(items()).toHaveLength(2);
    await act(async () => sendNames());
    await waitFor(() => expect(items()?.map(({ title }) => title)).toEqual(["kasia_m", "name-tomek", "name-ewa"]));

    // The names asked for here never come
    act(() => pushJoinRequests([{ ...joinRequest, userId: "ewa" }]));
    await waitFor(() => expect(items()?.map(({ title }) => title)).toEqual(["kasia_m", "name-ewa"]));
  });

  it("names a deleted account in general terms", async () => {
    vi.mocked(getUserProfiles).mockResolvedValue([]);
    const { items } = renderItems();

    await waitFor(() => expect(items()?.at(-1)?.title).toBe("Someone"));
  });

  it("throws when a kind could not be read, so that Start says so", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(usersApi.getReceivedFriendRequests).mockRejectedValue(new Error("unavailable"));
    const { findByText } = renderItems();

    expect(await findByText("unavailable")).toBeInTheDocument();
  });
});
