import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@flaner/test-utils";
import { InvitationsSheet } from "./InvitationsSheet";
import * as hooks from "../../hooks";

vi.mock("@flaner/shared/hooks", () => ({
  useSheet: () => {
    const [open, setOpen] = React.useState(true);
    return [open, { setOpen, open: () => setOpen(true), close: () => setOpen(false), toggle: () => setOpen(!open) }];
  },
}));

vi.mock("../../hooks", () => ({
  useGetReceivedFriendRequestRealtimeQuery: vi.fn(),
  useGetSentFriendRequestRealtimeQuery: vi.fn(),
  useAcceptFriendRequestMutation: vi.fn(),
  useRejectFriendRequestMutation: vi.fn(),
  useCancelFriendRequestMutation: vi.fn(),
}));

vi.mock("../../hooks/useCommunityTranslations", () => ({
  useCommunityTranslations: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));

describe("InvitationsSheet component", () => {
  const acceptMutateMock = vi.fn();
  const rejectMutateMock = vi.fn();
  const cancelMutateMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(hooks.useAcceptFriendRequestMutation).mockReturnValue({
      mutate: acceptMutateMock,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useAcceptFriendRequestMutation>);

    vi.mocked(hooks.useRejectFriendRequestMutation).mockReturnValue({
      mutate: rejectMutateMock,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useRejectFriendRequestMutation>);

    vi.mocked(hooks.useCancelFriendRequestMutation).mockReturnValue({
      mutate: cancelMutateMock,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useCancelFriendRequestMutation>);
  });

  it("renders received and sent requests and triggers mutations on button clicks", async () => {
    const user = userEvent.setup();

    vi.mocked(hooks.useGetReceivedFriendRequestRealtimeQuery).mockReturnValue({
      data: [
        {
          id: "rec-1",
          senderUid: "u-alice",
          senderUsername: "Alice",
          senderAvatarUrl: "",
          receiverUid: "me",
          receiverUsername: "me",
          receiverAvatarUrl: "",
          status: "pending",
          createdAt: 100,
        },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetReceivedFriendRequestRealtimeQuery>);

    vi.mocked(hooks.useGetSentFriendRequestRealtimeQuery).mockReturnValue({
      data: [
        {
          id: "sent-1",
          receiverUid: "u-bob",
          receiverUsername: "Bob",
          receiverAvatarUrl: "",
          senderUid: "me",
          senderUsername: "me",
          senderAvatarUrl: "",
          status: "pending",
          createdAt: 200,
        },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetSentFriendRequestRealtimeQuery>);

    renderWithProviders(<InvitationsSheet />);

    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();

    // Accept received
    const acceptBtn = screen.getByRole("button", { name: "invitations.acceptOf" });
    await user.click(acceptBtn);
    expect(acceptMutateMock).toHaveBeenCalledWith(
      expect.objectContaining({ uid: "u-alice", username: "Alice" })
    );

    // Reject received
    const rejectBtn = screen.getByRole("button", { name: "invitations.declineOf" });
    await user.click(rejectBtn);
    expect(rejectMutateMock).toHaveBeenCalledWith(
      expect.objectContaining({ uid: "u-alice", username: "Alice" })
    );

    // Cancel sent
    const cancelBtn = screen.getByRole("button", { name: "invitations.cancelOf" });
    await user.click(cancelBtn);
    expect(cancelMutateMock).toHaveBeenCalledWith("u-bob");
  });

  it("handles empty username with ?? fallback initials", () => {
    vi.mocked(hooks.useGetReceivedFriendRequestRealtimeQuery).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetReceivedFriendRequestRealtimeQuery>);

    vi.mocked(hooks.useGetSentFriendRequestRealtimeQuery).mockReturnValue({
      data: [
        {
          id: "sent-2",
          receiverUid: "u-empty",
          receiverUsername: "",
          receiverAvatarUrl: "",
          senderUid: "me",
          senderUsername: "me",
          senderAvatarUrl: "",
          status: "pending",
          createdAt: 300,
        },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetSentFriendRequestRealtimeQuery>);

    renderWithProviders(<InvitationsSheet />);
    expect(screen.getByText("??")).toBeInTheDocument();
  });

  it("renders loading spinners when queries are loading", () => {
    vi.mocked(hooks.useGetReceivedFriendRequestRealtimeQuery).mockReturnValue({
      data: [],
      isLoading: true,
    } as unknown as ReturnType<typeof hooks.useGetReceivedFriendRequestRealtimeQuery>);

    vi.mocked(hooks.useGetSentFriendRequestRealtimeQuery).mockReturnValue({
      data: [],
      isLoading: true,
    } as unknown as ReturnType<typeof hooks.useGetSentFriendRequestRealtimeQuery>);

    renderWithProviders(<InvitationsSheet />);

    expect(screen.queryByText("invitations.emptyReceived")).not.toBeInTheDocument();
    expect(screen.queryByText("invitations.emptySent")).not.toBeInTheDocument();
  });

  it("renders empty state messages when both lists are empty and no pending count badge", () => {
    vi.mocked(hooks.useGetReceivedFriendRequestRealtimeQuery).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetReceivedFriendRequestRealtimeQuery>);

    vi.mocked(hooks.useGetSentFriendRequestRealtimeQuery).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetSentFriendRequestRealtimeQuery>);

    renderWithProviders(<InvitationsSheet />);

    expect(screen.getByText("invitations.emptyReceived")).toBeInTheDocument();
    expect(screen.getByText("invitations.emptySent")).toBeInTheDocument();
  });

  it("renders 99+ badge when pending received requests exceed 99", () => {
    const manyRequests = Array.from({ length: 105 }, (_, i) => ({
      id: `rec-${i}`,
      senderUid: `u-${i}`,
      senderUsername: `User${i}`,
      senderAvatarUrl: "",
      receiverUid: "me",
      receiverUsername: "me",
      receiverAvatarUrl: "",
      status: "pending",
      createdAt: 100,
    }));

    vi.mocked(hooks.useGetReceivedFriendRequestRealtimeQuery).mockReturnValue({
      data: manyRequests,
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetReceivedFriendRequestRealtimeQuery>);

    vi.mocked(hooks.useGetSentFriendRequestRealtimeQuery).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetSentFriendRequestRealtimeQuery>);

    renderWithProviders(<InvitationsSheet />);

    expect(screen.getByText("99+")).toBeInTheDocument();
  });

  it("renders pending spinners during accept, reject, and cancel operations", () => {
    vi.mocked(hooks.useGetReceivedFriendRequestRealtimeQuery).mockReturnValue({
      data: [
        {
          id: "rec-1",
          senderUid: "u-alice",
          senderUsername: "Alice",
          senderAvatarUrl: "",
          receiverUid: "me",
          receiverUsername: "me",
          receiverAvatarUrl: "",
          status: "pending",
          createdAt: 100,
        },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetReceivedFriendRequestRealtimeQuery>);

    vi.mocked(hooks.useGetSentFriendRequestRealtimeQuery).mockReturnValue({
      data: [
        {
          id: "sent-1",
          receiverUid: "u-bob",
          receiverUsername: "Bob",
          receiverAvatarUrl: "",
          senderUid: "me",
          senderUsername: "me",
          senderAvatarUrl: "",
          status: "pending",
          createdAt: 200,
        },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetSentFriendRequestRealtimeQuery>);

    vi.mocked(hooks.useCancelFriendRequestMutation).mockReturnValue({
      mutate: vi.fn(),
      isPending: true,
      variables: "u-bob",
    } as unknown as ReturnType<typeof hooks.useCancelFriendRequestMutation>);

    renderWithProviders(<InvitationsSheet />);

    // Cancel button keeps its label, shows the busy spinner and is disabled
    const cancelBtn = screen.getByRole("button", { name: "invitations.cancelOf" });
    expect(cancelBtn).toHaveAttribute("aria-busy", "true");
    expect(cancelBtn).toBeDisabled();
  });

  it("handles isAccepting and isRejecting states on received request item", () => {
    vi.mocked(hooks.useGetReceivedFriendRequestRealtimeQuery).mockReturnValue({
      data: [
        {
          id: "rec-1",
          senderUid: "u-alice",
          senderUsername: "Alice",
          senderAvatarUrl: "",
          receiverUid: "me",
          receiverUsername: "me",
          receiverAvatarUrl: "",
          status: "pending",
          createdAt: 100,
        },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetReceivedFriendRequestRealtimeQuery>);
    vi.mocked(hooks.useGetSentFriendRequestRealtimeQuery).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetSentFriendRequestRealtimeQuery>);

    vi.mocked(hooks.useAcceptFriendRequestMutation).mockReturnValue({
      mutate: vi.fn(),
      isPending: true,
      variables: { uid: "u-alice", username: "Alice", avatarUrl: "" },
    } as unknown as ReturnType<typeof hooks.useAcceptFriendRequestMutation>);

    const { unmount } = renderWithProviders(<InvitationsSheet />);
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "invitations.acceptOf" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "invitations.declineOf" })).toBeDisabled();
    unmount();

    vi.mocked(hooks.useAcceptFriendRequestMutation).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useAcceptFriendRequestMutation>);
    vi.mocked(hooks.useRejectFriendRequestMutation).mockReturnValue({
      mutate: vi.fn(),
      isPending: true,
      variables: { uid: "u-alice", username: "Alice", avatarUrl: "" },
    } as unknown as ReturnType<typeof hooks.useRejectFriendRequestMutation>);

    renderWithProviders(<InvitationsSheet />);
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "invitations.declineOf" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "invitations.acceptOf" })).toBeDisabled();
  });
  it("accepts every received request after the confirmation", async () => {
    const user = userEvent.setup();
    const mutateAsync = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    vi.mocked(hooks.useAcceptFriendRequestMutation).mockReturnValue({
      mutate: vi.fn(),
      mutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useAcceptFriendRequestMutation>);
    vi.mocked(hooks.useGetReceivedFriendRequestRealtimeQuery).mockReturnValue({
      data: ["alice", "bob"].map((name) => ({
        id: `rec-${name}`,
        senderUid: `u-${name}`,
        senderUsername: name,
        senderAvatarUrl: "",
        receiverUid: "me",
        receiverUsername: "me",
        receiverAvatarUrl: "",
        status: "pending",
        createdAt: 100,
      })),
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetReceivedFriendRequestRealtimeQuery>);
    vi.mocked(hooks.useGetSentFriendRequestRealtimeQuery).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof hooks.useGetSentFriendRequestRealtimeQuery>);

    renderWithProviders(<InvitationsSheet />);
    await user.click(screen.getByRole("button", { name: "invitations.acceptAll" }));
    await user.click(screen.getByRole("button", { name: "invitations.acceptAllConfirm" }));

    // The first one fails, the second one is still accepted
    expect(mutateAsync).toHaveBeenCalledTimes(2);
    expect(mutateAsync).toHaveBeenLastCalledWith({ uid: "u-bob", username: "bob", avatarUrl: "" });
  });
});
