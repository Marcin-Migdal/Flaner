import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMockUser, renderWithProviders } from "@flaner/test-utils";
import type { SplitGroup } from "../../../../api/splits";
import type { SplitGroupMember } from "../../../../hooks/useSplitGroupMembers";
import { SplitGroupHeader } from "./SplitGroupHeader";

const mockUser = createMockUser({ uid: "user-1", username: "Alice", email: "alice@flaner.app" });

vi.mock("../../../../hooks/api/query", () => ({
  useSearchParticipantsQuery: () => ({ data: [], isLoading: false }),
}));

vi.mock("../../../../hooks/api/mutation", () => ({
  useAddParticipantToGroupMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useRemoveParticipantFromGroupMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const mockGroup: SplitGroup = {
  id: "grp-1",
  name: "Camping Trip",
  description: "Weekend in the woods",
  defaultCurrency: "EUR",
  lastUsedCurrency: "EUR",
  createdBy: "user-1",
  participants: ["user-1", "user-2"],
  formerParticipants: [],
  simplifyDebts: false,
  totalSpent: {},
  balances: {},
  pairBalances: {},
  expensesCount: 0,
  settlementsCount: 0,
  status: "active",
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

const mockMembers: SplitGroupMember[] = [
  { id: "user-1", name: "Alice", avatarUrl: "", isCurrentUser: true },
  { id: "user-2", name: "Bob", avatarUrl: "", isCurrentUser: false },
];

describe("SplitGroupHeader", () => {
  it("renders group title and a description that unfolds", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <SplitGroupHeader
        group={mockGroup}
        members={mockMembers}
        isMembersLoading={false}
        onBack={vi.fn()}
        isOwner
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
      { user: mockUser },
    );

    expect(screen.getByText("Camping Trip")).toBeInTheDocument();
    const description = screen.getByRole("button", { name: "Weekend in the woods" });
    expect(description).toHaveAttribute("aria-expanded", "false");
    await user.click(description);
    expect(description).toHaveAttribute("aria-expanded", "true");
  });

  it("lets the group's creator edit and delete it from the menu", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onDelete = vi.fn();

    renderWithProviders(
      <SplitGroupHeader
        group={mockGroup}
        members={mockMembers}
        isMembersLoading={false}
        isOwner
        onBack={vi.fn()}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
      { user: mockUser },
    );

    await user.click(screen.getByRole("button", { name: "splits.dashboard.moreActions" }));
    await user.click(screen.getByRole("menuitem", { name: "splits.actions.edit" }));
    expect(onEdit).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "splits.dashboard.moreActions" }));
    await user.click(screen.getByRole("menuitem", { name: "splits.actions.delete" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("has no menu for the other participants", () => {
    renderWithProviders(
      <SplitGroupHeader
        group={mockGroup}
        members={mockMembers}
        isMembersLoading={false}
        isOwner={false}
        onBack={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
      { user: mockUser },
    );

    expect(screen.queryByRole("button", { name: "splits.dashboard.moreActions" })).not.toBeInTheDocument();
  });

  it("triggers onBack when back button is clicked", async () => {
    const user = userEvent.setup();
    const onBackMock = vi.fn();

    renderWithProviders(
      <SplitGroupHeader
        group={mockGroup}
        members={mockMembers}
        isMembersLoading={false}
        onBack={onBackMock}
        isOwner
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
      { user: mockUser },
    );

    const backBtn = screen.getByRole("button", { name: "splits.dashboard.back" });
    await user.click(backBtn);
    expect(onBackMock).toHaveBeenCalledTimes(1);
  });

  it("renders skeletons when isMembersLoading is true", () => {
    const { container } = renderWithProviders(
      <SplitGroupHeader
        group={mockGroup}
        members={mockMembers}
        isMembersLoading={true}
        onBack={vi.fn()}
        isOwner
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
      { user: mockUser },
    );

    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
  });

  it("opens members popover when clicking avatar button", async () => {
    const user = userEvent.setup();
    const manyMembers: SplitGroupMember[] = [
      { id: "user-1", name: "Alice", avatarUrl: "", isCurrentUser: true },
      { id: "u-2", name: "Bob", avatarUrl: "", isCurrentUser: false },
    ];

    renderWithProviders(
      <SplitGroupHeader
        group={mockGroup}
        members={manyMembers}
        isMembersLoading={false}
        onBack={vi.fn()}
        isOwner
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
      { user: mockUser },
    );

    const avatarButtons = screen.getAllByRole("button", { name: "splits.members.title" });
    await user.click(avatarButtons[0]);
    expect(await screen.findByText("splits.members.creatorBadge")).toBeInTheDocument();
  });

  it("opens members popover when clicking overflow badge", async () => {
    const user = userEvent.setup();
    const manyMembers: SplitGroupMember[] = [
      { id: "user-1", name: "Alice", avatarUrl: "", isCurrentUser: true },
      { id: "u-2", name: "Bob", avatarUrl: "", isCurrentUser: false },
      { id: "u-3", name: "Charlie", avatarUrl: "", isCurrentUser: false },
      { id: "u-4", name: "David", avatarUrl: "", isCurrentUser: false },
      { id: "u-5", name: "Eve", avatarUrl: "", isCurrentUser: false },
      { id: "u-6", name: "Frank", avatarUrl: "", isCurrentUser: false },
      { id: "u-7", name: "Grace", avatarUrl: "", isCurrentUser: false },
      { id: "u-8", name: "Heidi", avatarUrl: "", isCurrentUser: false },
    ];
    const groupWithMany = {
      ...mockGroup,
      participants: manyMembers.map((m) => m.id),
    };

    renderWithProviders(
      <SplitGroupHeader
        group={groupWithMany}
        members={manyMembers}
        isMembersLoading={false}
        onBack={vi.fn()}
        isOwner
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
      { user: mockUser },
    );

    const overflowBtn = screen.getByText("+3");
    await user.click(overflowBtn);
    expect(await screen.findByText("splits.members.creatorBadge")).toBeInTheDocument();
  });
});
