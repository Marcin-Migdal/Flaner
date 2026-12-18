import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMockUser, renderWithProviders } from "@flaner/test-utils";
import { GroupInvitationsSheet } from "./GroupInvitationsSheet";
import * as hooks from "../../../hooks";

vi.mock("@flaner/shared/hooks", () => ({
  useSheet: () => {
    const [open, setOpen] = React.useState(true);
    return [open, { setOpen, open: () => setOpen(true), close: () => setOpen(false), toggle: () => setOpen(!open) }];
  },
}));

vi.mock("../../../hooks", () => ({
  useGetUserGroupInvitationsQuery: vi.fn(),
  useGetUsersQuery: vi.fn(),
  useAcceptGroupInvitationMutation: vi.fn(),
  useRejectGroupInvitationMutation: vi.fn(),
}));

vi.mock("../../../hooks/useCommunityTranslations", () => ({
  useCommunityTranslations: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key),
    i18n: { language: "en" },
  }),
}));

const signedInUser = createMockUser({ uid: "user-123" });

describe("GroupInvitationsSheet component", () => {
  const acceptMutateAsync = vi.fn();
  const rejectMutateAsync = vi.fn();

  const invitation = (groupId: string, invitedByUserId = "invitor-1") => ({
    groupId,
    groupName: `Group ${groupId}`,
    groupAvatarUrl: null,
    userId: "user-123",
    invitedByUserId,
    invitedAt: 1000,
  });

  const mockInvitations = (data: ReturnType<typeof invitation>[], isLoading = false) =>
    vi.mocked(hooks.useGetUserGroupInvitationsQuery).mockReturnValue({
      data,
      isLoading,
    } as unknown as ReturnType<typeof hooks.useGetUserGroupInvitationsQuery>);

  beforeEach(() => {
    vi.clearAllMocks();
    acceptMutateAsync.mockResolvedValue(undefined);
    rejectMutateAsync.mockResolvedValue(undefined);
    vi.mocked(hooks.useAcceptGroupInvitationMutation).mockReturnValue({
      mutateAsync: acceptMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useAcceptGroupInvitationMutation>);

    vi.mocked(hooks.useRejectGroupInvitationMutation).mockReturnValue({
      mutateAsync: rejectMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useRejectGroupInvitationMutation>);

    vi.mocked(hooks.useGetUsersQuery).mockReturnValue({
      data: [{ uid: "invitor-1", username: "Anna" } as never],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetUsersQuery>);
  });

  it("returns null when there are no invitations", () => {
    mockInvitations([]);

    const { container } = renderWithProviders(<GroupInvitationsSheet />, { user: signedInUser });
    expect(container).toBeEmptyDOMElement();
  });

  it("shows each group with who invited and accepts one", async () => {
    const user = userEvent.setup();
    mockInvitations([invitation("g-1")]);

    renderWithProviders(<GroupInvitationsSheet />, { user: signedInUser });

    expect(screen.getByText("Group g-1")).toBeInTheDocument();
    expect(screen.getByText(/groupInvitations\.meta .*"name":"Anna"/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "invitations.acceptOf" }));
    expect(acceptMutateAsync).toHaveBeenCalledWith({ groupId: "g-1", userId: "user-123" });
  });

  it("declines an invitation", async () => {
    const user = userEvent.setup();
    mockInvitations([invitation("g-1")]);

    renderWithProviders(<GroupInvitationsSheet />, { user: signedInUser });
    await user.click(screen.getByRole("button", { name: "invitations.declineOf" }));

    expect(rejectMutateAsync).toHaveBeenCalledWith({ groupId: "g-1", userId: "user-123" });
  });

  it("names an unknown invitor", () => {
    mockInvitations([invitation("g-1", "nobody")]);

    renderWithProviders(<GroupInvitationsSheet />, { user: signedInUser });

    expect(screen.getByText(/"name":"groupInvitations\.someone"/)).toBeInTheDocument();
  });

  it("accepts all after the confirmation and goes on past a failure", async () => {
    const user = userEvent.setup();
    mockInvitations([invitation("g-1"), invitation("g-2"), invitation("g-3")]);
    acceptMutateAsync.mockRejectedValueOnce(new Error("permission-denied"));

    renderWithProviders(<GroupInvitationsSheet />, { user: signedInUser });
    await user.click(screen.getByRole("button", { name: "invitations.acceptAll" }));
    expect(acceptMutateAsync).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "groupInvitations.acceptAllConfirm" }));

    expect(acceptMutateAsync).toHaveBeenCalledTimes(3);
    expect(acceptMutateAsync).toHaveBeenLastCalledWith({ groupId: "g-3", userId: "user-123" });
  });

  it("shows no rows while loading", () => {
    mockInvitations([invitation("g-1")], true);

    renderWithProviders(<GroupInvitationsSheet />, { user: signedInUser });

    expect(screen.queryByText("Group g-1")).not.toBeInTheDocument();
  });

  it("does nothing when signed out", async () => {
    const user = userEvent.setup();
    mockInvitations([invitation("g-1")]);

    renderWithProviders(<GroupInvitationsSheet />, { user: null });
    await user.click(screen.getByRole("button", { name: "invitations.acceptOf" }));

    expect(acceptMutateAsync).not.toHaveBeenCalled();
  });
});
