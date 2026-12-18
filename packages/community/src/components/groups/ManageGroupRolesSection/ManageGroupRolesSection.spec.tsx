import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders, createMockGroup } from "@flaner/test-utils";
import { ManageGroupRolesSection } from "./ManageGroupRolesSection";
import * as mutations from "../../../hooks/api/mutation";
import { DEFAULT_ROLE_PERMISSIONS } from "../../../api/groups";

vi.mock("../../../hooks/api/mutation", () => ({
  useUpdateGroupRolePermissionsMutation: vi.fn(),
}));

vi.mock("../../../hooks/useCommunityTranslations", () => ({
  useCommunityTranslations: () => ({
    t: (key: string, params?: Record<string, string>) => (params ? `${key}:${Object.values(params).join("|")}` : key),
    i18n: { language: "en" },
  }),
}));

const checkbox = (permission: string, role: string) =>
  screen.getByRole("checkbox", {
    name: `manageGroupSheet.permissionFor:manageGroupSheet.permissions.${permission}.title|manageGroupSheet.role_${role}`,
  });

describe("ManageGroupRolesSection component", () => {
  const mutateAsyncMock = vi.fn();
  const onCancel = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(mutations.useUpdateGroupRolePermissionsMutation).mockReturnValue({
      mutateAsync: mutateAsyncMock,
      isPending: false,
    } as unknown as ReturnType<typeof mutations.useUpdateGroupRolePermissionsMutation>);
  });

  it("shows one table: a row per permission, a column per role, checked as stored", () => {
    const group = createMockGroup({ id: "grp-1", rolePermissions: undefined });
    renderWithProviders(<ManageGroupRolesSection groupId="grp-1" group={group} onCancel={onCancel} />);

    expect(screen.getByText("manageGroupSheet.ownerCanAll")).toBeInTheDocument();
    for (const role of ["admin", "moderator", "member"] as const) {
      expect(screen.getByRole("columnheader", { name: `manageGroupSheet.roleShort_${role}` })).toBeInTheDocument();
      for (const permission of ["editGroup", "manageMembers", "manageRequests", "inviteMembers"] as const) {
        const box = checkbox(permission, role);
        if (DEFAULT_ROLE_PERMISSIONS[role][permission]) expect(box).toBeChecked();
        else expect(box).not.toBeChecked();
      }
    }
  });

  it("saves every role's permissions with the change once something changed", async () => {
    const user = userEvent.setup();
    const group = createMockGroup({ id: "grp-1", rolePermissions: undefined });
    mutateAsyncMock.mockResolvedValueOnce(undefined);
    renderWithProviders(<ManageGroupRolesSection groupId="grp-1" group={group} onCancel={onCancel} />);

    const saveBtn = screen.getByRole("button", { name: "manageGroupSheet.saveChanges" });
    expect(saveBtn).toBeDisabled();

    await user.click(checkbox("editGroup", "moderator"));
    expect(saveBtn).toBeEnabled();
    await user.click(saveBtn);

    expect(mutateAsyncMock).toHaveBeenCalledWith({
      groupId: "grp-1",
      rolePermissions: {
        ...DEFAULT_ROLE_PERMISSIONS,
        moderator: { ...DEFAULT_ROLE_PERMISSIONS.moderator, editGroup: true },
      },
    });

    // Unchecking it again leaves nothing to save
    await user.click(checkbox("editGroup", "moderator"));
    expect(saveBtn).toBeDisabled();
  });

  it("keeps the table when saving fails (the error toast is global)", async () => {
    const user = userEvent.setup();
    mutateAsyncMock.mockRejectedValueOnce(new Error("denied"));
    renderWithProviders(<ManageGroupRolesSection groupId="grp-1" group={createMockGroup({ id: "grp-1" })} onCancel={onCancel} />);

    await user.click(checkbox("inviteMembers", "member"));
    await user.click(screen.getByRole("button", { name: "manageGroupSheet.saveChanges" }));

    expect(checkbox("inviteMembers", "member")).toBeChecked();
  });

  it("cancels from the footer", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ManageGroupRolesSection groupId="grp-1" group={createMockGroup({ id: "grp-1" })} onCancel={onCancel} />);

    await user.click(screen.getByRole("button", { name: "groupDetails.cancelBtn" }));
    expect(onCancel).toHaveBeenCalled();
  });

  it("shows the saving state and locks the checkboxes", () => {
    vi.mocked(mutations.useUpdateGroupRolePermissionsMutation).mockReturnValue({
      mutateAsync: mutateAsyncMock,
      isPending: true,
    } as unknown as ReturnType<typeof mutations.useUpdateGroupRolePermissionsMutation>);
    renderWithProviders(<ManageGroupRolesSection groupId="grp-1" group={createMockGroup({ id: "grp-1" })} onCancel={onCancel} />);

    expect(screen.getByRole("button", { name: "manageGroupSheet.saveChanges" })).toHaveAttribute("data-busy", "true");
    expect(checkbox("editGroup", "admin")).toBeDisabled();
  });
});
