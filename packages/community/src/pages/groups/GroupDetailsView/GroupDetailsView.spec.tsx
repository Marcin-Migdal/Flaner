import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders, createMockGroup, createMockUser } from "@flaner/test-utils";
import { GroupDetailsView } from "./GroupDetailsView";
import * as hooks from "../../../hooks";
import type { Group } from "../../../api/groups";

const mockNavigate = vi.fn();

let mockGroupId: string | undefined = "grp-1";

vi.mock("react-router", async () => {
  const actual = await vi.importActual("react-router");
  return {
    ...actual,
    useParams: () => ({ groupId: mockGroupId }),
    useNavigate: () => mockNavigate,
  };
});


vi.mock("../../../components/groups/InviteToGroupModal", () => ({
  InviteToGroupModal: () => <div data-testid="invite-modal" />,
}));

vi.mock("../../../components/groups/ManageGroupSheet", () => ({
  ManageGroupSheet: () => <div data-testid="manage-group-sheet" />,
}));

vi.mock("../../../components/groups/JoinRequestsPanel", () => ({
  JoinRequestsPanel: () => <div data-testid="join-requests-panel" />,
}));

vi.mock("../../../components/groups/GroupMembersSection", () => ({
  GroupMembersSection: ({ members }: { members: { userId: string }[] }) => (
    <div data-testid="members-section">{members.map((m) => m.userId).join(",")}</div>
  ),
}));

vi.mock("../../../hooks", () => ({
  useGetUserGroupsQuery: vi.fn(),
  useGetGroupQuery: vi.fn(),
  useGetGroupMembersQuery: vi.fn(),
  useGetUserGroupRequestQuery: vi.fn(),
  useAddGroupMemberMutation: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useRequestJoinGroupMutation: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useRemoveGroupMemberMutation: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
}));

vi.mock("../../../hooks/useCommunityTranslations", () => ({
  useCommunityTranslations: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      if (params?.count) return `${key}:${params.count}`;
      return key;
    },
    i18n: { language: "en" },
  }),
}));

const currentUser = createMockUser({ uid: "user-123", username: "currentuser" });

describe("GroupDetailsView page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGroupId = "grp-1";
    vi.mocked(hooks.useGetUserGroupRequestQuery).mockReturnValue({
      data: null,
    } as unknown as ReturnType<typeof hooks.useGetUserGroupRequestQuery>);

    vi.mocked(hooks.useGetGroupMembersQuery).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetGroupMembersQuery>);
  });

  it("renders loading state when group data is loading", () => {
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({
      data: [],
    } as unknown as ReturnType<typeof hooks.useGetUserGroupsQuery>);

    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({
      data: undefined,
      isLoading: true,
    } as unknown as ReturnType<typeof hooks.useGetGroupQuery>);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });

    expect(screen.getByText("groupDetails.loading")).toBeInTheDocument();
  });

  it("renders not found state when group does not exist", () => {
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({
      data: [],
    } as unknown as ReturnType<typeof hooks.useGetUserGroupsQuery>);

    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({
      data: null,
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetGroupQuery>);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });

    expect(screen.getByText("groupDetails.notFound")).toBeInTheDocument();
  });

  it("renders group details and members for an active member", () => {
    const mockGroup = createMockGroup({
      id: "grp-1",
      name: "Mountain Hikers",
      type: "public",
      description: "Hikes and trails",
    }) as unknown as Group;

    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({
      data: [mockGroup],
    } as unknown as ReturnType<typeof hooks.useGetUserGroupsQuery>);

    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({
      data: mockGroup,
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetGroupQuery>);

    vi.mocked(hooks.useGetGroupMembersQuery).mockReturnValue({
      data: [{ userId: "user-123", role: "owner", joinedAt: 100 }],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetGroupMembersQuery>);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });

    expect(screen.getByText("Mountain Hikers")).toBeInTheDocument();
    expect(screen.getByText("Hikes and trails")).toBeInTheDocument();
    expect(screen.getByTestId("members-section")).toHaveTextContent("user-123");
    expect(screen.getByText("manageGroupSheet.role_owner")).toBeInTheDocument();
    expect(screen.getByTestId("manage-group-sheet")).toBeInTheDocument();
    expect(screen.getByText(/groupDetails\.membersCount/)).toBeInTheDocument();
  });

  it("renders access denied for non-member in private group", async () => {
    const user = userEvent.setup();
    const mockGroup: Group = createMockGroup({ id: "grp-1", type: "private" });
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [] } as never);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup, isLoading: false } as never);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });
    expect(screen.getByText("groupDetails.accessDenied")).toBeInTheDocument();
    const backBtn = screen.getByRole("button");
    await user.click(backBtn);
  });

  it("renders access denied when the group listener loses access while the group is shown", () => {
    const mockGroup: Group = createMockGroup({ id: "grp-1", type: "private" });
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [mockGroup] } as never);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup, isLoading: false, isError: true } as never);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });

    expect(screen.getByText("groupDetails.accessDenied")).toBeInTheDocument();
  });

  it("treats a failing member list as removed from the group before the memberships update", () => {
    const mockGroup: Group = createMockGroup({ id: "grp-1", type: "private" });
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [mockGroup] } as never);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup, isLoading: false } as never);
    vi.mocked(hooks.useGetGroupMembersQuery).mockReturnValue({
      data: [{ userId: "user-123", role: "member", joinedAt: 100 }],
      isLoading: false,
      isError: true,
    } as never);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });

    expect(screen.getByText("groupDetails.accessDenied")).toBeInTheDocument();
  });

  it("shows the loader instead of access denied while the user's groups are loading", () => {
    const mockGroup: Group = createMockGroup({ id: "grp-1", type: "private" });
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: undefined, isPending: true, isLoading: false } as never);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup, isLoading: false } as never);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });

    expect(screen.getByText("groupDetails.loading")).toBeInTheDocument();
    expect(screen.queryByText("groupDetails.accessDenied")).not.toBeInTheDocument();
  });

  it("allows non-member to join a public group without approval", async () => {
    const user = userEvent.setup();
    const joinGroupMock = vi.fn().mockResolvedValue(undefined);
    vi.mocked(hooks.useAddGroupMemberMutation).mockReturnValue({
      mutateAsync: joinGroupMock,
      isPending: false,
    } as never);

    const mockGroup: Group = createMockGroup({ id: "grp-1", type: "public", requiresApproval: false });
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [] } as never);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup, isLoading: false } as never);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });
    // Outsiders cannot read the member list, so no (always 0) member count
    expect(screen.queryByText(/groupDetails\.membersCount/)).not.toBeInTheDocument();
    const joinBtn = screen.getByRole("button", { name: "groupDetails.joinGroup" });
    await user.click(joinBtn);
    expect(joinGroupMock).toHaveBeenCalledWith({ groupId: "grp-1", userId: "user-123" });
  });

  it("allows non-member to request joining a public group with approval", async () => {
    const user = userEvent.setup();
    const requestJoinMock = vi.fn().mockResolvedValue(undefined);
    vi.mocked(hooks.useRequestJoinGroupMutation).mockReturnValue({
      mutateAsync: requestJoinMock,
      isPending: false,
    } as never);

    const mockGroup: Group = createMockGroup({ id: "grp-1", type: "public", requiresApproval: true });
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [] } as never);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup, isLoading: false } as never);
    vi.mocked(hooks.useGetUserGroupRequestQuery).mockReturnValue({ data: null } as never);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });
    const reqBtn = screen.getByRole("button", { name: "groupDetails.requestToJoin" });
    await user.click(reqBtn);
    expect(requestJoinMock).toHaveBeenCalledWith("grp-1");
  });

  it("shows request pending when user has already requested to join", () => {
    const mockGroup: Group = createMockGroup({ id: "grp-1", type: "public", requiresApproval: true });
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [] } as never);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup, isLoading: false } as never);
    vi.mocked(hooks.useGetUserGroupRequestQuery).mockReturnValue({
      data: { userId: "user-123", requestedAt: 100 },
    } as never);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });
    expect(screen.getByText("groupDetails.requestPending")).toBeInTheDocument();
  });

  it("allows non-owner member to leave group", async () => {
    const user = userEvent.setup();
    const leaveGroupMock = vi.fn().mockResolvedValue(undefined);
    vi.mocked(hooks.useRemoveGroupMemberMutation).mockReturnValue({
      mutateAsync: leaveGroupMock,
      isPending: false,
    } as never);

    const mockGroup: Group = createMockGroup({ id: "grp-1", ownerId: "owner-999" });
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [mockGroup] } as never);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup, isLoading: false } as never);
    vi.mocked(hooks.useGetGroupMembersQuery).mockReturnValue({
      data: [
        { userId: "owner-999", role: "owner", joinedAt: 100 },
        { userId: "user-123", role: "member", joinedAt: 200 },
      ],
      isLoading: false,
    } as never);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });
    // Open more options dropdown
    const moreBtn = screen.getByRole("button", { name: "groupDetails.moreOptions" });
    await user.click(moreBtn);

    const leaveItem = screen.getByText("groupDetails.leaveGroup");
    await user.click(leaveItem);

    expect(screen.getByText("groupDetails.leaveConfirmTitle")).toBeInTheDocument();
    const confirmBtn = screen.getByRole("button", { name: "groupDetails.confirmLeaveBtn" });
    await user.click(confirmBtn);

    expect(leaveGroupMock).toHaveBeenCalledWith({ groupId: "grp-1", userId: "user-123" });
  });

  it("copies link to clipboard when share button is clicked", async () => {
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const mockGroup: Group = createMockGroup({ id: "grp-1" });
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [mockGroup] } as never);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup, isLoading: false } as never);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });
    const copyBtn = screen.getByRole("button", { name: "groupDetails.copyLinkBtn" });
    await user.click(copyBtn);
    expect(writeTextMock).toHaveBeenCalled();
  });

  it("goes back to the list and opens the invite modal", async () => {
    const user = userEvent.setup();
    const mockGroup: Group = createMockGroup({ id: "grp-1", ownerId: "user-123" });
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [mockGroup] } as never);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup, isLoading: false } as never);
    vi.mocked(hooks.useGetGroupMembersQuery).mockReturnValue({
      data: [
        { userId: "user-123", role: "owner", joinedAt: 100 },
        { userId: "user-already-friend", role: "member", joinedAt: 200 },
      ],
      isLoading: false,
    } as never);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });

    // Check back button navigates to /community/groups
    const backBtn = screen.getByText("groupDetails.backToList").closest("div")?.querySelector("button");
    expect(backBtn).not.toBeNull();
    if (backBtn) {
      await user.click(backBtn);
      expect(mockNavigate).toHaveBeenCalledWith("/community/groups");
    }

    // Check invite friends button opens invite modal
    const inviteBtn = screen.getByRole("button", { name: "groupDetails.inviteFriends" });
    await user.click(inviteBtn);
    expect(screen.getByTestId("invite-modal")).toBeInTheDocument();
  });

  it("handles unauthenticated user attempting to join or leave", async () => {
    const user = userEvent.setup();

    const joinMutationMock = vi.fn();
    vi.mocked(hooks.useAddGroupMemberMutation).mockReturnValue({
      mutateAsync: joinMutationMock,
      isPending: false,
    } as never);

    const mockGroup: Group = createMockGroup({ id: "grp-1", type: "public", requiresApproval: false });
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [] } as never);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup, isLoading: false } as never);
    vi.mocked(hooks.useGetGroupMembersQuery).mockReturnValue({ data: [], isLoading: false } as never);

    renderWithProviders(<GroupDetailsView />, { user: null });

    const joinBtn = screen.getByRole("button", { name: "groupDetails.joinGroup" });
    await user.click(joinBtn);
    expect(joinMutationMock).not.toHaveBeenCalled();

    // Test unauthenticated request to join
    const requestJoinMutationMock = vi.fn();
    vi.mocked(hooks.useRequestJoinGroupMutation).mockReturnValue({
      mutateAsync: requestJoinMutationMock,
      isPending: false,
    } as never);
    const approvalGroup = createMockGroup({ id: "grp-1", type: "public", requiresApproval: true });
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: approvalGroup, isLoading: false } as never);

    renderWithProviders(<GroupDetailsView />, { user: null });
    const requestBtn = screen.getByRole("button", { name: "groupDetails.requestToJoin" });
    await user.click(requestBtn);
    expect(requestJoinMutationMock).not.toHaveBeenCalled();

    // Test unauthenticated leave group
    const leaveMutationMock = vi.fn();
    vi.mocked(hooks.useRemoveGroupMemberMutation).mockReturnValue({
      mutateAsync: leaveMutationMock,
      isPending: false,
    } as never);
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [approvalGroup] } as never);
    vi.mocked(hooks.useGetGroupMembersQuery).mockReturnValue({
      data: [{ userId: "another-user", role: "member", joinedAt: 100 }],
      isLoading: false,
    } as never);

    renderWithProviders(<GroupDetailsView />, { user: null });
    const moreBtn = screen.getByLabelText("groupDetails.moreOptions");
    await user.click(moreBtn);
    const leaveItem = screen.getByText("groupDetails.leaveGroup");
    await user.click(leaveItem);
    const confirmLeaveBtn = screen.getByRole("button", { name: "groupDetails.confirmLeaveBtn" });
    await user.click(confirmLeaveBtn);
    expect(leaveMutationMock).not.toHaveBeenCalled();
  });

  it("handles missing groupId parameter gracefully", () => {
    mockGroupId = undefined;
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: undefined, isLoading: true } as never);
    vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [] } as never);

    renderWithProviders(<GroupDetailsView />, { user: currentUser });

    expect(screen.getByText("groupDetails.loading")).toBeInTheDocument();
    mockGroupId = "grp-1";
  });

  describe("join requests panel", () => {
    const showAs = (role: "owner" | "moderator", group: Partial<Group>) => {
      const mockGroup = createMockGroup({ id: "grp-1", ...group }) as unknown as Group;
      vi.mocked(hooks.useGetUserGroupsQuery).mockReturnValue({ data: [mockGroup] } as never);
      vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup, isLoading: false } as never);
      vi.mocked(hooks.useGetGroupMembersQuery).mockReturnValue({
        data: [{ userId: "user-123", role, joinedAt: 100 }],
        isLoading: false,
      } as never);
      renderWithProviders(<GroupDetailsView />, { user: currentUser });
    };

    it("shows the panel and the approval badge in a public group with approval", () => {
      showAs("owner", { type: "public", requiresApproval: true });
      expect(screen.getByTestId("join-requests-panel")).toBeInTheDocument();
      expect(screen.getByText("groupDetails.approvalBadge")).toBeInTheDocument();
    });

    it("hides it without the permission", () => {
      // Default permissions: moderators do not answer requests
      showAs("moderator", { type: "public", requiresApproval: true });
      expect(screen.queryByTestId("join-requests-panel")).not.toBeInTheDocument();
      expect(screen.getByTestId("members-section")).toBeInTheDocument();
    });

    it("hides it in a public group without approval", () => {
      showAs("owner", { type: "public", requiresApproval: false });
      expect(screen.queryByTestId("join-requests-panel")).not.toBeInTheDocument();
      expect(screen.queryByText("groupDetails.approvalBadge")).not.toBeInTheDocument();
    });

    it("hides it in a private group even with approval stored", () => {
      showAs("owner", { type: "private", requiresApproval: true });
      expect(screen.queryByTestId("join-requests-panel")).not.toBeInTheDocument();
    });
  });
});
