import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders, createMockUser } from "@flaner/test-utils";
import { GroupMembersSection, VISIBLE_PEOPLE } from "./GroupMembersSection";
import * as hooks from "../../../hooks";
import type { FriendStatus } from "../../../hooks";
import type { GroupMember } from "../../../api/groups";

vi.mock("../../../hooks", () => ({
  useGetUsersQuery: vi.fn(),
  useFriendStatus: vi.fn(),
  useSendFriendRequestMutation: vi.fn(),
  useCancelFriendRequestMutation: vi.fn(),
  useAcceptFriendRequestMutation: vi.fn(),
  useRejectFriendRequestMutation: vi.fn(),
}));

vi.mock("../../../hooks/useCommunityTranslations", () => ({
  useCommunityTranslations: () => ({
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key}:${Object.values(params).join("|")}` : key),
    i18n: { language: "en" },
  }),
}));

const me = createMockUser({ uid: "me", username: "me" });
const mutation = (isPending = false) => ({ mutate: vi.fn(), isPending });

const setup = (members: GroupMember[], statuses: Record<string, FriendStatus> = {}) => {
  vi.mocked(hooks.useFriendStatus).mockReturnValue((uid) => (uid === "me" ? "self" : (statuses[uid] ?? "none")));
  vi.mocked(hooks.useGetUsersQuery).mockReturnValue({
    data: members.map((m) => ({ uid: m.userId, username: m.userId === "me" ? "me" : `name-${m.userId}` })),
    isLoading: false,
  } as unknown as ReturnType<typeof hooks.useGetUsersQuery>);
  return renderWithProviders(<GroupMembersSection members={members} />, { user: me });
};

const member = (userId: string, role: GroupMember["role"] = "member"): GroupMember => ({ userId, role, joinedAt: 1 });
const row = (name: string) => screen.getByText(name).closest("li") as HTMLElement;

describe("GroupMembersSection", () => {
  const send = mutation();
  const cancel = mutation();
  const accept = mutation();
  const reject = mutation();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(hooks.useSendFriendRequestMutation).mockReturnValue(send as unknown as ReturnType<typeof hooks.useSendFriendRequestMutation>);
    vi.mocked(hooks.useCancelFriendRequestMutation).mockReturnValue(cancel as unknown as ReturnType<typeof hooks.useCancelFriendRequestMutation>);
    vi.mocked(hooks.useAcceptFriendRequestMutation).mockReturnValue(accept as unknown as ReturnType<typeof hooks.useAcceptFriendRequestMutation>);
    vi.mocked(hooks.useRejectFriendRequestMutation).mockReturnValue(reject as unknown as ReturnType<typeof hooks.useRejectFriendRequestMutation>);
  });

  it("groups the people: those running the group, then members, each role as a caption", () => {
    setup([member("m1"), member("me", "owner"), member("a1", "admin"), member("mod1", "moderator")]);

    expect(screen.getByRole("heading", { level: 2, name: "groupDetails.peopleTitle" })).toBeInTheDocument();
    const leaders = screen.getByRole("region", { name: "groupDetails.leadersGroup:3" });
    expect(within(leaders).getAllByRole("listitem")).toHaveLength(3);
    expect(within(row("me")).getByText("groupDetails.you")).toBeInTheDocument();
    expect(within(row("me")).getByText("manageGroupSheet.role_owner")).toBeInTheDocument();
    // No friend action on your own row
    expect(within(row("me")).queryByRole("button")).not.toBeInTheDocument();

    const plain = screen.getByRole("region", { name: "groupDetails.membersGroup:1" });
    expect(within(plain).getByText("name-m1")).toBeInTheDocument();
  });

  it("shows the friend action of each status on the right", async () => {
    const user = userEvent.setup();
    setup([member("me", "owner"), member("f1"), member("in1"), member("out1"), member("none1")], {
      f1: "friend",
      in1: "incoming",
      out1: "outgoing",
    });

    expect(within(row("name-f1")).getByText("groupDetails.isFriend")).toBeInTheDocument();

    expect(within(row("name-in1")).getByText("groupDetails.roleInvitesYou:manageGroupSheet.role_member")).toBeInTheDocument();
    await user.click(within(row("name-in1")).getByRole("button", { name: /accept/i }));
    expect(accept.mutate).toHaveBeenCalledWith({ uid: "in1", username: "name-in1", avatarUrl: undefined });
    await user.click(within(row("name-in1")).getByRole("button", { name: /decline/i }));
    expect(reject.mutate).toHaveBeenCalledWith({ uid: "in1", username: "name-in1", avatarUrl: undefined });

    expect(within(row("name-out1")).getByText("groupDetails.invited")).toBeInTheDocument();
    await user.click(within(row("name-out1")).getByRole("button", { name: /cancel/i }));
    expect(cancel.mutate).toHaveBeenCalledWith("out1");

    await user.click(within(row("name-none1")).getByRole("button", { name: "groupDetails.addFriend" }));
    expect(send.mutate).toHaveBeenCalledWith({ uid: "none1", username: "name-none1", avatarUrl: undefined });
  });

  it("folds a long group behind \"Show N more\"", async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: VISIBLE_PEOPLE + 5 }, (_, i) => member(`m${String(i).padStart(2, "0")}`));
    setup([member("me", "owner"), ...many]);

    const plain = screen.getByRole("region", { name: `groupDetails.membersGroup:${many.length}` });
    expect(within(plain).getAllByRole("listitem")).toHaveLength(VISIBLE_PEOPLE);
    await user.click(within(plain).getByRole("button", { name: "groupDetails.showMore:5" }));
    expect(within(plain).getAllByRole("listitem")).toHaveLength(many.length);
  });

  it("filters by name and shows an empty state without matches", async () => {
    const user = userEvent.setup();
    setup([member("me", "owner"), member("ann"), member("bob")]);

    const search = screen.getByRole("searchbox", { name: "groupDetails.searchMember" });
    await user.type(search, "ANN");
    expect(screen.queryByRole("region", { name: /leadersGroup/ })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "groupDetails.membersGroup:1" })).toBeInTheDocument();

    await user.type(search, "x");
    expect(screen.getByText("groupDetails.noMatchTitle")).toBeInTheDocument();
  });

  it("shows a loading line while the profiles load", () => {
    vi.mocked(hooks.useFriendStatus).mockReturnValue(() => "none");
    vi.mocked(hooks.useGetUsersQuery).mockReturnValue({ data: undefined, isLoading: true } as unknown as ReturnType<
      typeof hooks.useGetUsersQuery
    >);
    renderWithProviders(<GroupMembersSection members={[member("x")]} />, { user: me });
    expect(screen.getByText("groupDetails.loadingMembers")).toBeInTheDocument();
  });
});
