import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createMockNotification, createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import { toast } from "@flaner/shared/utils";
import type { AppNotification } from "@flaner/shared/api";
import { InvitationList } from "@flaner/ui-components";
import { NotificationCard } from "./NotificationCard";

const { mockNavigate, mockAccept, mockDecline } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockAccept: vi.fn(),
  mockDecline: vi.fn(),
}));

// Targets and answers come from the MFEs at runtime; here stand-ins for the community ones
vi.mock("../../../utils/loadNotificationTargets", () => ({
  loadNotificationTargets: async () => ({
    friend_request: () => "/community/friends#friend-requests",
    friend_request_accepted: () => "/community/friends",
    budget_invitation: () => "/planning/budget/invitations",
  }),
  loadNotificationAnswers: async () => ({ friend_request: { accept: mockAccept, decline: mockDecline } }),
}));

vi.mock("react-router", async () => ({
  ...(await vi.importActual("react-router")),
  useNavigate: () => mockNavigate,
}));

vi.mock("@flaner/shared/utils", async () => ({
  ...(await vi.importActual("@flaner/shared/utils")),
  toast: { failure: vi.fn() },
}));

const me = createMockUser({ uid: "me", username: "marta", avatarUrl: "" });

const renderCard = (overrides: Partial<AppNotification> = {}, i18nInstance = createTestI18n()) => {
  const handlers = { onRead: vi.fn(), onClosePopover: vi.fn() };
  renderWithProviders(
    // Rows always sit in an `InvitationList` (its tooltips need the provider it holds)
    <InvitationList label="Today" count={1}>
      <NotificationCard
        notification={createMockNotification({ id: "notif-1", senderUsername: "kasia_m", createdAt: Date.now() - 60000, ...overrides })}
        {...handlers}
      />
    </InvitationList>,
    { i18nInstance, user: me },
  );
  return handlers;
};

describe("NotificationCard", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the sender, the text and the time", () => {
    renderCard({ type: "friend_request_accepted" });

    expect(screen.getByText("kasia_m")).toBeInTheDocument();
    expect(screen.getByText("notifications.friendAccepted")).toBeInTheDocument();
    expect(screen.getByText(/ago$/)).toBeInTheDocument();
  });

  it("names the group in the text", () => {
    const i18n = createTestI18n({ en: { common: { "notifications.groupDeleted": "deletes <b>{{groupName}}</b>" } } });
    renderCard({ type: "group_deleted", groupName: "Hikers" }, i18n);

    expect(screen.getByText("Hikers")).toHaveClass("font-semibold");
  });

  it("shows the date instead of the time for an older notification", () => {
    renderCard({ type: "friend_request_accepted", createdAt: new Date(2026, 11, 14).getTime() });

    expect(screen.getByText("12/14/2026")).toBeInTheDocument();
  });

  it("marks it read, opens its target and closes the list when clicked", async () => {
    const user = userEvent.setup();
    const { onRead, onClosePopover } = renderCard({ type: "friend_request_accepted" });

    await user.click(screen.getByRole("button", { name: /kasia_m/ }));

    expect(onRead).toHaveBeenCalledWith("notif-1");
    expect(onClosePopover).toHaveBeenCalled();
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/community/friends"));
  });

  it("does not mark a read one again", async () => {
    const user = userEvent.setup();
    const { onRead } = renderCard({ type: "friend_request_accepted", read: true });

    await user.click(screen.getByRole("button", { name: /kasia_m/ }));

    expect(onRead).not.toHaveBeenCalled();
    await waitFor(() => expect(mockNavigate).toHaveBeenCalled());
  });

  it("does not navigate when no MFE declares a target for the type", async () => {
    const user = userEvent.setup();
    const { onClosePopover } = renderCard({ type: "group_deleted", groupName: "Hikers" });

    await user.click(screen.getByRole("button", { name: /kasia_m/ }));

    await waitFor(() => expect(onClosePopover).toHaveBeenCalled());
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("shows an unread dot on an unread notification without an answer", () => {
    renderCard({ type: "friend_request_accepted" });

    expect(screen.getByText("notifications.unread")).toBeInTheDocument();
  });

  it("answers an unread invitation in place, as the signed-in user", async () => {
    const user = userEvent.setup();
    renderCard({ type: "friend_request" });

    await user.click(await screen.findByRole("button", { name: "invitations.acceptOf" }));
    await user.click(screen.getByRole("button", { name: "invitations.declineOf" }));

    const notification = expect.objectContaining({ id: "notif-1" });
    const signedIn = { uid: "me", username: "marta", avatarUrl: "" };
    expect(mockAccept).toHaveBeenCalledWith(notification, signedIn);
    expect(mockDecline).toHaveBeenCalledWith(notification, signedIn);
    expect(screen.queryByText("notifications.unread")).not.toBeInTheDocument();
  });

  it("tells the user when an answer fails and lets them try again", async () => {
    const user = userEvent.setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockAccept.mockRejectedValueOnce(new Error("offline"));
    renderCard({ type: "friend_request" });

    await user.click(await screen.findByRole("button", { name: "invitations.acceptOf" }));

    await waitFor(() => expect(toast.failure).toHaveBeenCalledWith("notifications.answerFailed"));
    expect(screen.getByRole("button", { name: "invitations.acceptOf" })).toBeEnabled();
  });

  it("has no answers on a read invitation (it may be answered already)", async () => {
    renderCard({ type: "friend_request", read: true });

    await waitFor(() => expect(screen.getByRole("button", { name: /kasia_m/ })).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "invitations.acceptOf" })).not.toBeInTheDocument();
  });

  it("opens a Budget invitation for review instead of accepting it", async () => {
    const user = userEvent.setup();
    const { onRead } = renderCard({ type: "budget_invitation", budgetAccountId: "acc-1" });

    expect(screen.queryByRole("button", { name: "invitations.acceptOf" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "invitations.review" }));

    expect(onRead).toHaveBeenCalledWith("notif-1");
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/planning/budget/invitations"));
  });
});
