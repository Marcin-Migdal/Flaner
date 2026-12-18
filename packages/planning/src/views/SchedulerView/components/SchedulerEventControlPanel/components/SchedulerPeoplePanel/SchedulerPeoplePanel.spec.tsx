import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@flaner/test-utils";
import type { SchedulerEvent } from "../../../../../../api/events/types";
import type { ParticipantCandidates, ParticipantResult } from "../../../../../../api/participants";
import { SchedulerPeoplePanel, type SchedulerPeoplePanelProps } from "./SchedulerPeoplePanel";

const mockUpdateEvent = vi.fn((_vars: unknown, options?: { onSuccess?: () => void }) => {
  options?.onSuccess?.();
  return Promise.resolve();
});

vi.mock("../../../../../../hooks/api/mutation", () => ({
  useUpdateEventMutation: () => ({ mutateAsync: mockUpdateEvent, isPending: false }),
}));

const candidates: ParticipantCandidates = {
  friends: [
    { type: "user", id: "user-2", name: "Bob", username: "Bob", usernameLower: "bob" },
    { type: "user", id: "user-4", name: "Dan", username: "Dan", usernameLower: "dan" },
  ],
  groups: [{ type: "group", id: "g-1", name: "Climbers", memberIds: ["user-1", "user-2", "user-5", "user-6"] }],
};

vi.mock("../../../../../../hooks/api/query", () => ({
  useGetParticipantCandidatesQuery: () => ({ data: candidates, isPending: false, isError: false }),
}));

const event: SchedulerEvent = {
  id: "ev-1",
  name: "Summer Camp",
  description: "",
  creatorId: "user-1",
  participants: ["user-1", "user-2", "user-3"],
  proposedDates: [
    { start: "2026-07-01", end: "2026-07-01", color: "blue", votes: { "user-1": "yes", "user-2": "no" } },
    { start: "2026-07-08", end: "2026-07-10", color: "teal", votes: { "user-2": "maybe" } },
  ],
  isFinalized: false,
  createdAt: 1,
  updatedAt: 1,
};

const profiles: ParticipantResult[] = ["Alice", "Bob", "Cleo"].map((name, i) => ({
  type: "user",
  id: `user-${i + 1}`,
  name,
  username: name,
  usernameLower: name.toLowerCase(),
}));

const renderPanel = (props: Partial<SchedulerPeoplePanelProps> = {}) =>
  renderWithProviders(
    <SchedulerPeoplePanel
      open
      onOpenChange={vi.fn()}
      event={event}
      participants={profiles}
      currentUserId="user-1"
      isOwner
      {...props}
    />,
  );

const names = () =>
  within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((row) => row.textContent?.match(/(Alice|Bob|Cleo)/)?.[0]);

describe("SchedulerPeoplePanel", () => {
  beforeEach(() => {
    mockUpdateEvent.mockClear();
  });

  it("lists who does not vote first, then the user, each vote expandable per date", async () => {
    const user = userEvent.setup();
    renderPanel();

    expect(names()).toEqual(["Cleo", "Alice", "Bob"]);
    expect(screen.getByText("scheduler.panel.notVoting")).toBeInTheDocument();

    // Bob, the last row
    await user.click(screen.getAllByRole("button", { name: "scheduler.panel.showVotes" })[1]);
    expect(screen.getByText("voting.no")).toBeInTheDocument();
    expect(screen.getByText("voting.maybe")).toBeInTheDocument();
  });

  it("lets the organiser remove a person after confirming", async () => {
    const user = userEvent.setup();
    renderPanel();

    // Not the organiser themselves
    expect(screen.getAllByRole("button", { name: "scheduler.panel.remove" })).toHaveLength(2);
    await user.click(screen.getAllByRole("button", { name: "scheduler.panel.remove" })[0]);
    await user.click(await screen.findByRole("button", { name: "scheduler.panel.removeConfirm.confirm" }));

    expect(mockUpdateEvent).toHaveBeenCalledWith(
      { eventId: "ev-1", data: { participants: ["user-1", "user-2"] } },
      expect.anything(),
    );
  });

  it("adds a friend and a group right away and undoes an add", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole("button", { name: "scheduler.panel.addPeople" }));
    expect(screen.getByText("scheduler.add.title")).toBeInTheDocument();
    // Bob is already in the event
    expect(screen.getByText("scheduler.add.inEvent")).toBeInTheDocument();

    // Dan (friends come first), then the group
    await user.click(screen.getAllByRole("button", { name: "scheduler.add.addName" })[0]);
    await waitFor(() =>
      expect(mockUpdateEvent).toHaveBeenLastCalledWith({
        eventId: "ev-1",
        data: { participants: ["user-1", "user-2", "user-3", "user-4"] },
      }),
    );

    // The group adds only its members who are not in yet, on top of the friend just added
    await user.click(await screen.findByRole("button", { name: "scheduler.add.addName" }));
    await waitFor(() =>
      expect(mockUpdateEvent).toHaveBeenLastCalledWith({
        eventId: "ev-1",
        data: { participants: ["user-1", "user-2", "user-3", "user-4", "user-5", "user-6"] },
      }),
    );

    await user.click(screen.getAllByRole("button", { name: "scheduler.add.undo" })[0]);
    await waitFor(() =>
      expect(mockUpdateEvent).toHaveBeenLastCalledWith({
        eventId: "ev-1",
        data: { participants: ["user-1", "user-2", "user-3", "user-5", "user-6"] },
      }),
    );

    await user.click(screen.getByRole("button", { name: "scheduler.add.done" }));
    expect(screen.getByText("scheduler.panel.title")).toBeInTheDocument();
  });

  it("filters friends and groups by the search", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole("button", { name: "scheduler.panel.addPeople" }));
    await user.type(screen.getByPlaceholderText("scheduler.add.search"), "clim");

    expect(screen.getByText("Climbers")).toBeInTheDocument();
    expect(screen.queryByText("Dan")).not.toBeInTheDocument();

    await user.clear(screen.getByPlaceholderText("scheduler.add.search"));
    await user.type(screen.getByPlaceholderText("scheduler.add.search"), "zzz");
    expect(screen.getByText("scheduler.add.noResults")).toBeInTheDocument();
  });

  it("shows a participant the list without adding or removing", () => {
    renderPanel({ isOwner: false, currentUserId: "user-2" });

    expect(screen.queryByRole("button", { name: "scheduler.panel.addPeople" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "scheduler.panel.remove" })).not.toBeInTheDocument();
  });

  it("keeps the list of a confirmed event unchangeable", () => {
    renderPanel({ event: { ...event, isFinalized: true, finalizedSlotKey: "2026-07-01_2026-07-01" } });

    expect(screen.queryByRole("button", { name: "scheduler.panel.addPeople" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "scheduler.panel.remove" })).not.toBeInTheDocument();
    // Nobody is "not voting" once the date is confirmed
    expect(screen.queryByText("scheduler.panel.notVoting")).not.toBeInTheDocument();
  });
});
