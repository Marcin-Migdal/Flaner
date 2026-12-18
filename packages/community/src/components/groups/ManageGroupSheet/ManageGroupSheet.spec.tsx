import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders, createMockGroup, createMockUser } from "@flaner/test-utils";
import { useFormContext } from "react-hook-form";
import { ManageGroupSheet } from "./ManageGroupSheet";
import * as hooks from "../../../hooks";
import type { Group, GroupMember, RolePermissionsMap } from "../../../api/groups";

const mockCompressImage = vi.fn(async (file: File) => file);
const mockUploadToCloudinary = vi.fn(async (_file?: unknown) => "https://cloudinary.com/uploaded.png");
const mockNavigate = vi.fn();
let mockIsMobile = false;

vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useNavigate: () => mockNavigate,
}));

vi.mock("@flaner/shared/utils", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  compressImage: (file: File) => mockCompressImage(file),
  uploadToCloudinary: (file: File) => mockUploadToCloudinary(file),
}));

vi.mock("@flaner/ui-components", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  FormImagePicker: ({ name }: { name: string }) => {
    const { setValue } = useFormContext();
    return (
      <>
        <button
          type="button"
          data-testid="set-manage-avatar-file"
          onClick={() => setValue(name, new File(["avatar"], "avatar.png", { type: "image/png" }), { shouldDirty: true })}
        >
          Set File Avatar
        </button>
        {/* The real picker reports a removed photo as null */}
        <button type="button" data-testid="remove-manage-avatar" onClick={() => setValue(name, null, { shouldDirty: true })}>
          Remove Avatar
        </button>
      </>
    );
  },
}));

vi.mock("@flaner/shared/hooks", () => ({
  useIsMobile: () => mockIsMobile,
  useSheet: () => {
    const [open, setOpen] = React.useState(true);
    return [open, { setOpen }];
  },
}));

vi.mock("../ManageGroupMembersList", () => ({
  ManageGroupMembersList: ({ members }: { members: GroupMember[] }) => (
    <div data-testid="members-list">{members.length}</div>
  ),
}));

vi.mock("../ManageGroupRolesSection", () => ({
  ManageGroupRolesSection: ({ onCancel }: { onCancel: () => void }) => (
    <button type="button" data-testid="permissions-table" onClick={onCancel}>
      permissions
    </button>
  ),
}));

vi.mock("../../../hooks", () => ({
  useGetGroupQuery: vi.fn(),
  useGetGroupMembersQuery: vi.fn(),
  useUpdateGroupMutation: vi.fn(),
  useDeleteGroupMutation: vi.fn(),
}));

vi.mock("../../../hooks/useCommunityTranslations", () => ({
  useCommunityTranslations: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));

const members: GroupMember[] = [
  { userId: "user-owner", role: "owner", joinedAt: 100 },
  { userId: "user-admin", role: "admin", joinedAt: 150 },
  { userId: "user-mod", role: "moderator", joinedAt: 180 },
  { userId: "user-2", role: "member", joinedAt: 200 },
];

const mockGroup = (overrides: Partial<Group> = {}) =>
  createMockGroup({
    id: "grp-1",
    name: "Alpine Climbers",
    ownerId: "user-owner",
    type: "public",
    requiresApproval: true,
    description: "We love peaks",
    ...overrides,
  }) as unknown as Group;

const renderAs = (uid: string) => renderWithProviders(<ManageGroupSheet groupId="grp-1" />, { user: createMockUser({ uid }) });

describe("ManageGroupSheet component", () => {
  const updateGroupMutateAsync = vi.fn();
  const deleteGroupMutateAsync = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsMobile = false;
    vi.mocked(hooks.useUpdateGroupMutation).mockReturnValue({
      mutateAsync: updateGroupMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useUpdateGroupMutation>);
    vi.mocked(hooks.useDeleteGroupMutation).mockReturnValue({
      mutateAsync: deleteGroupMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useDeleteGroupMutation>);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({ data: mockGroup() } as unknown as ReturnType<typeof hooks.useGetGroupQuery>);
    vi.mocked(hooks.useGetGroupMembersQuery).mockReturnValue({
      data: members,
    } as unknown as ReturnType<typeof hooks.useGetGroupMembersQuery>);
  });

  it("gives the owner the three tabs, on the right side on desktop", () => {
    renderAs("user-owner");

    expect(screen.getByRole("dialog")).toHaveAttribute("data-side", "right");
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "manageGroupSheet.tab_group",
      "manageGroupSheet.tab_people",
      "manageGroupSheet.tab_permissions",
    ]);
    expect(screen.getByRole("tab", { name: "manageGroupSheet.tab_group" })).toHaveAttribute("aria-selected", "true");
  });

  it("opens as a bottom sheet on a phone", () => {
    mockIsMobile = true;
    renderAs("user-owner");
    expect(screen.getByRole("dialog")).toHaveAttribute("data-side", "bottom");
  });

  it("shows someone who may only manage people the list without tabs", () => {
    // Default permissions: an admin manages members but does not edit the group
    renderAs("user-admin");

    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.getByTestId("members-list")).toHaveTextContent("4");
    expect(screen.queryByLabelText("groupForm.nameLabel")).not.toBeInTheDocument();
  });

  it("gives a moderator allowed to edit the group only that tab, without delete", () => {
    const rolePermissions: RolePermissionsMap = {
      admin: { editGroup: false, manageMembers: true, manageRequests: true, inviteMembers: true },
      moderator: { editGroup: true, manageMembers: false, manageRequests: false, inviteMembers: true },
      member: { editGroup: false, manageMembers: false, manageRequests: false, inviteMembers: false },
    };
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({
      data: mockGroup({ rolePermissions }),
    } as unknown as ReturnType<typeof hooks.useGetGroupQuery>);
    renderAs("user-mod");

    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.getByLabelText("groupForm.nameLabel")).toHaveValue("Alpine Climbers");
    expect(screen.queryByRole("button", { name: "manageGroupSheet.deleteGroupBtn" })).not.toBeInTheDocument();
  });

  it("switches tabs: people and permissions", async () => {
    const user = userEvent.setup();
    renderAs("user-owner");

    await user.click(screen.getByRole("tab", { name: "manageGroupSheet.tab_people" }));
    expect(screen.getByTestId("members-list")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "manageGroupSheet.tab_permissions" }));
    await user.click(screen.getByTestId("permissions-table"));
    // Its Cancel closes the sheet
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("saves the same group data as before: name, description, visibility, approval and avatar", async () => {
    const user = userEvent.setup();
    updateGroupMutateAsync.mockResolvedValueOnce(undefined);
    renderAs("user-owner");

    const saveBtn = screen.getByRole("button", { name: "manageGroupSheet.saveChanges" });
    expect(saveBtn).toBeDisabled();

    const nameInput = screen.getByLabelText("groupForm.nameLabel");
    await user.clear(nameInput);
    await user.type(nameInput, "New Alpine Club");
    await user.click(screen.getByRole("radio", { name: /groupForm\.private/ }));
    await user.click(saveBtn);

    expect(updateGroupMutateAsync).toHaveBeenCalledWith({
      groupId: "grp-1",
      data: {
        name: "New Alpine Club",
        description: "We love peaks",
        type: "private",
        requiresApproval: true,
        avatarUrl: null,
      },
    });
  });

  it("keeps an unsaved edit when switching tabs and back", async () => {
    const user = userEvent.setup();
    renderAs("user-owner");

    const nameInput = screen.getByLabelText("groupForm.nameLabel");
    await user.clear(nameInput);
    await user.type(nameInput, "Draft name");
    await user.click(screen.getByRole("tab", { name: "manageGroupSheet.tab_permissions" }));
    await user.click(screen.getByRole("tab", { name: "manageGroupSheet.tab_group" }));

    expect(screen.getByLabelText("groupForm.nameLabel")).toHaveValue("Draft name");
    expect(screen.getByRole("button", { name: "manageGroupSheet.saveChanges" })).toBeEnabled();
  });

  it("shows the approval switch only for a public group", async () => {
    const user = userEvent.setup();
    renderAs("user-owner");

    expect(screen.getByRole("radio", { name: /groupForm\.public/ })).toBeChecked();
    expect(screen.getByLabelText(/groupForm\.approvalLabel/)).toBeChecked();

    await user.click(screen.getByRole("radio", { name: /groupForm\.private/ }));
    expect(screen.queryByLabelText(/groupForm\.approvalLabel/)).not.toBeInTheDocument();
  });

  it("uploads a picked photo before saving", async () => {
    const user = userEvent.setup();
    updateGroupMutateAsync.mockResolvedValueOnce(undefined);
    renderAs("user-owner");

    await user.click(screen.getByTestId("set-manage-avatar-file"));
    await user.click(screen.getByRole("button", { name: "manageGroupSheet.saveChanges" }));

    expect(mockCompressImage).toHaveBeenCalled();
    expect(updateGroupMutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ avatarUrl: "https://cloudinary.com/uploaded.png" }) }),
    );
  });

  it("clears the saved photo when it was removed", async () => {
    const user = userEvent.setup();
    updateGroupMutateAsync.mockResolvedValueOnce(undefined);
    vi.mocked(hooks.useGetGroupQuery).mockReturnValue({
      data: mockGroup({ avatarUrl: "https://cloudinary.com/old.png" }),
    } as unknown as ReturnType<typeof hooks.useGetGroupQuery>);
    renderAs("user-owner");

    await user.click(screen.getByTestId("remove-manage-avatar"));
    await user.click(screen.getByRole("button", { name: "manageGroupSheet.saveChanges" }));

    expect(updateGroupMutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ avatarUrl: null }) }),
    );
  });

  it("reports a failed save", async () => {
    const user = userEvent.setup();
    updateGroupMutateAsync.mockRejectedValueOnce(new Error("Save failed"));
    renderAs("user-owner");

    const nameInput = screen.getByLabelText("groupForm.nameLabel");
    await user.clear(nameInput);
    await user.type(nameInput, "Failed Save Name");
    await user.click(screen.getByRole("button", { name: "manageGroupSheet.saveChanges" }));

    expect(reportError).toHaveBeenCalledWith(expect.any(Error));
  });

  it("lets the owner delete the group after a confirmation", async () => {
    const user = userEvent.setup();
    deleteGroupMutateAsync.mockResolvedValueOnce(undefined);
    renderAs("user-owner");

    await user.click(screen.getByRole("button", { name: "manageGroupSheet.deleteGroupBtn" }));
    await user.click(screen.getByRole("button", { name: "manageGroupSheet.deleteConfirmBtn" }));

    expect(deleteGroupMutateAsync).toHaveBeenCalledWith("grp-1");
    expect(mockNavigate).toHaveBeenCalledWith("/community/groups");
  });

  it("stays on the group when deleting fails", async () => {
    const user = userEvent.setup();
    deleteGroupMutateAsync.mockRejectedValueOnce(new Error("denied"));
    renderAs("user-owner");

    await user.click(screen.getByRole("button", { name: "manageGroupSheet.deleteGroupBtn" }));
    await user.click(screen.getByRole("button", { name: "manageGroupSheet.deleteConfirmBtn" }));

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("closes from the footer's Cancel", async () => {
    const user = userEvent.setup();
    renderAs("user-owner");

    await user.click(screen.getByRole("button", { name: "groupDetails.cancelBtn" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
