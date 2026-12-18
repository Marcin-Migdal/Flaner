import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders, createMockGroup, createMockUser } from "@flaner/test-utils";
import { ManageGroupMembersList } from "./ManageGroupMembersList";
import * as hooks from "../../../hooks";
import { getGroupAuthorization, type Group, type GroupMember } from "../../../api/groups";

vi.mock("../../../hooks", () => ({
  useGetUsersQuery: vi.fn(),
  useUpdateGroupMemberRoleMutation: vi.fn(),
  useTransferGroupOwnershipMutation: vi.fn(),
  useRemoveGroupMemberMutation: vi.fn(),
}));

vi.mock("../../../hooks/useCommunityTranslations", () => ({
  useCommunityTranslations: () => ({
    t: (key: string, params?: Record<string, string>) => (params ? `${key}:${Object.values(params).join("|")}` : key),
    i18n: { language: "en" },
  }),
}));

const members: GroupMember[] = [
  { userId: "user-owner", role: "owner", joinedAt: 100 },
  { userId: "user-admin", role: "admin", joinedAt: 150 },
  { userId: "user-mod", role: "moderator", joinedAt: 180 },
  { userId: "user-2", role: "member", joinedAt: 200 },
];

const group = createMockGroup({ id: "grp-1", ownerId: "user-owner" }) as unknown as Group;

const renderAs = (uid: string) =>
  renderWithProviders(
    <ManageGroupMembersList groupId="grp-1" members={members} auth={getGroupAuthorization({ group, members, userId: uid })} />,
    { user: createMockUser({ uid }) },
  );

const row = (name: string) => screen.getByText(name).closest("li") as HTMLElement;

describe("ManageGroupMembersList", () => {
  const updateRoleMutate = vi.fn();
  const transferMutateAsync = vi.fn();
  const removeMutateAsync = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(hooks.useGetUsersQuery).mockReturnValue({
      data: [
        { uid: "user-owner", username: "OwnerBob" },
        { uid: "user-admin", username: "AdminAlice" },
        { uid: "user-mod", username: "ModDave", avatarUrl: "https://example.com/dave.jpg" },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetUsersQuery>);
    vi.mocked(hooks.useUpdateGroupMemberRoleMutation).mockReturnValue({
      mutate: updateRoleMutate,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useUpdateGroupMemberRoleMutation>);
    vi.mocked(hooks.useTransferGroupOwnershipMutation).mockReturnValue({
      mutateAsync: transferMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useTransferGroupOwnershipMutation>);
    vi.mocked(hooks.useRemoveGroupMemberMutation).mockReturnValue({
      mutateAsync: removeMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useRemoveGroupMemberMutation>);
  });

  it("lists people by role; the owner's own row has a caption, the others a role select and ⋮", () => {
    renderAs("user-owner");

    // No profile: the uid stands in for the name
    const names = ["OwnerBob", "AdminAlice", "ModDave", "user-2"];
    expect(screen.getAllByRole("listitem").map((li) => names.find((name) => li.textContent?.includes(name)))).toEqual(names);
    expect(within(row("OwnerBob")).getByText("groupDetails.you")).toBeInTheDocument();
    expect(within(row("OwnerBob")).getByText("manageGroupSheet.role_owner")).toBeInTheDocument();
    expect(within(row("OwnerBob")).queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "manageGroupSheet.roleOf:AdminAlice" })).toBeInTheDocument();
    expect(screen.getByText("manageGroupSheet.menuHintOwner")).toBeInTheDocument();
  });

  it("changes a role from the select, offering only roles below the user's own", async () => {
    const user = userEvent.setup();
    renderAs("user-admin");

    // An admin does not manage the owner or another admin (themselves)
    expect(screen.queryByRole("combobox", { name: "manageGroupSheet.roleOf:OwnerBob" })).not.toBeInTheDocument();
    expect(screen.getByText("manageGroupSheet.menuHint")).toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: "manageGroupSheet.roleOf:user-2" }));
    expect(screen.queryByRole("option", { name: "manageGroupSheet.role_admin" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "manageGroupSheet.role_moderator" }));

    expect(updateRoleMutate).toHaveBeenCalledWith({ groupId: "grp-1", userId: "user-2", role: "moderator" });
  });

  it("ignores picking the role the member already has", async () => {
    const user = userEvent.setup();
    renderAs("user-owner");

    await user.click(screen.getByRole("combobox", { name: "manageGroupSheet.roleOf:ModDave" }));
    await user.click(screen.getByRole("option", { name: "manageGroupSheet.role_moderator" }));

    expect(updateRoleMutate).not.toHaveBeenCalled();
  });

  it("removes a member and hands over ownership after confirmations", async () => {
    const user = userEvent.setup();
    removeMutateAsync.mockResolvedValue(undefined);
    transferMutateAsync.mockResolvedValue(undefined);
    renderAs("user-owner");

    await user.click(screen.getByRole("button", { name: "manageGroupSheet.moreFor:user-2" }));
    await user.click(screen.getByRole("menuitem", { name: "manageGroupSheet.removeMember" }));
    await user.click(screen.getByRole("button", { name: "manageGroupSheet.removeConfirmBtn" }));
    expect(removeMutateAsync).toHaveBeenCalledWith({ groupId: "grp-1", userId: "user-2" });

    await user.click(screen.getByRole("button", { name: "manageGroupSheet.moreFor:AdminAlice" }));
    await user.click(screen.getByRole("menuitem", { name: "manageGroupSheet.transferOwnership" }));
    await user.click(screen.getByRole("button", { name: "manageGroupSheet.transferConfirmBtn" }));
    expect(transferMutateAsync).toHaveBeenCalledWith({ groupId: "grp-1", currentOwnerId: "user-owner", newOwnerId: "user-admin" });
  });

  it("keeps the confirmation open when removing or handing over fails", async () => {
    const user = userEvent.setup();
    removeMutateAsync.mockRejectedValueOnce(new Error("denied"));
    transferMutateAsync.mockRejectedValueOnce(new Error("denied"));
    renderAs("user-owner");

    await user.click(screen.getByRole("button", { name: "manageGroupSheet.moreFor:user-2" }));
    await user.click(screen.getByRole("menuitem", { name: "manageGroupSheet.removeMember" }));
    await user.click(screen.getByRole("button", { name: "manageGroupSheet.removeConfirmBtn" }));
    expect(screen.getByText("manageGroupSheet.removeConfirmTitle")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "groupDetails.cancelBtn" }));

    await user.click(screen.getByRole("button", { name: "manageGroupSheet.moreFor:user-2" }));
    await user.click(screen.getByRole("menuitem", { name: "manageGroupSheet.transferOwnership" }));
    await user.click(screen.getByRole("button", { name: "manageGroupSheet.transferConfirmBtn" }));
    expect(screen.getByText("manageGroupSheet.transferConfirmTitle")).toBeInTheDocument();
  });

  it("a moderator sees nobody to hand over and no ⋮ for higher roles", () => {
    renderAs("user-mod");
    // Default permissions: moderators do not manage members, so no row has actions
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /manageGroupSheet\.moreFor/ })).not.toBeInTheDocument();
  });

  it("filters by name and shows an empty state without matches", async () => {
    const user = userEvent.setup();
    renderAs("user-owner");

    await user.type(screen.getByRole("searchbox", { name: "groupDetails.searchMember" }), "dav");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);

    await user.type(screen.getByRole("searchbox", { name: "groupDetails.searchMember" }), "zzz");
    expect(screen.getByText("manageGroupSheet.noMatchTitle")).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it("shows a loading line while the profiles load", () => {
    vi.mocked(hooks.useGetUsersQuery).mockReturnValue({
      data: undefined,
      isLoading: true,
    } as unknown as ReturnType<typeof hooks.useGetUsersQuery>);
    renderAs("user-owner");
    expect(screen.getByText("groupDetails.loading")).toBeInTheDocument();
  });
});
