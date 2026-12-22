import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@flaner/test-utils";
import type { SchedulerEvent } from "../../../../../../api/events/types";
import type { ParticipantResult } from "../../../../../../api/participants";
import { SchedulerEventHeader, type SchedulerEventHeaderProps } from "./SchedulerEventHeader";

let mockIsMobile = false;

vi.mock("@flaner/shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@flaner/shared/hooks")>();
  return { ...actual, useIsMobile: () => mockIsMobile };
});

const event: SchedulerEvent = {
  id: "ev-1",
  name: "Summer Camp",
  description: "Camping trip",
  creatorId: "user-1",
  participants: ["user-1", "user-2"],
  endDate: "2026-06-20",
  proposedDates: [{ start: "2026-07-01", end: "2026-07-03", color: "blue" }],
  isFinalized: false,
  createdAt: 1,
  updatedAt: 1,
};

const finalized: SchedulerEvent = { ...event, isFinalized: true, finalizedSlotKey: "2026-07-01_2026-07-03" };

const participants: ParticipantResult[] = [
  { type: "user", id: "user-1", name: "Alice", username: "Alice", usernameLower: "alice" },
  { type: "user", id: "user-2", name: "Bob", username: "Bob", usernameLower: "bob" },
];

const openMenu = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "scheduler.moreActions" }));
  return (await screen.findAllByRole("menuitem")).map((item) => item.textContent);
};

const renderHeader = (props: Partial<SchedulerEventHeaderProps> = {}) => {
  const handlers = {
    onRejectUnvoted: vi.fn(),
    onSelectEvent: vi.fn(),
    onEditEvent: vi.fn(),
    onDeleteEvent: vi.fn(),
    onLeaveEvent: vi.fn(),
    onCreateEventClick: vi.fn(),
    onFinalizeClick: vi.fn(),
    onReopenClick: vi.fn(),
    onOpenPeople: vi.fn(),
  };
  renderWithProviders(
    <SchedulerEventHeader
      events={[event]}
      isEventsLoading={false}
      activeEvent={event}
      participants={participants}
      isOwner
      {...handlers}
      {...props}
    />,
  );
  return handlers;
};

describe("SchedulerEventHeader", () => {
  beforeEach(() => {
    mockIsMobile = false;
  });

  it("shows the event, its people and its deadline, and opens the people panel", async () => {
    const user = userEvent.setup();
    const { onOpenPeople } = renderHeader({ notVotingCount: 1 });

    expect(screen.getByRole("heading", { name: "Summer Camp" })).toBeInTheDocument();
    expect(screen.getByText("scheduler.deadline")).toBeInTheDocument();
    expect(screen.getByText("scheduler.people.notVoting")).toBeInTheDocument();
    expect(screen.getByText("Camping trip")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /scheduler\.people\.count/ }));
    expect(onOpenPeople).toHaveBeenCalled();
  });

  it("offers the organiser of an open event every action at once", async () => {
    const user = userEvent.setup();
    const handlers = renderHeader({ unvotedCount: 2 });

    await user.click(screen.getByRole("button", { name: "hub.addEvent" }));
    await user.click(screen.getByRole("button", { name: "scheduler.finalize" }));
    // Destructive last
    expect(await openMenu(user)).toEqual(["actions.edit", "scheduler.rejectUnvoted", "actions.delete"]);
    await user.click(screen.getByRole("menuitem", { name: "scheduler.rejectUnvoted" }));

    expect(handlers.onCreateEventClick).toHaveBeenCalled();
    expect(handlers.onRejectUnvoted).toHaveBeenCalled();
    expect(handlers.onFinalizeClick).toHaveBeenCalled();
  });

  it("edits and deletes the event from the organiser's menu", async () => {
    const user = userEvent.setup();
    const { onEditEvent, onDeleteEvent } = renderHeader();

    await user.click(screen.getByRole("button", { name: "scheduler.moreActions" }));
    await user.click(await screen.findByRole("menuitem", { name: "actions.edit" }));
    expect(onEditEvent).toHaveBeenCalledWith(event);

    await user.click(screen.getByRole("button", { name: "scheduler.moreActions" }));
    await user.click(await screen.findByRole("menuitem", { name: "actions.delete" }));
    expect(onDeleteEvent).toHaveBeenCalledWith({ id: "ev-1", name: "Summer Camp" });
  });

  it("switches the event from the title", async () => {
    const user = userEvent.setup();
    const { onSelectEvent } = renderHeader({ events: [event, { ...event, id: "ev-2", name: "Autumn Hike" }] });

    await user.click(screen.getByTitle("scheduler.switchEvent"));
    await user.click(await screen.findByRole("menuitem", { name: "Autumn Hike" }));

    expect(onSelectEvent).toHaveBeenCalledWith("ev-2");
  });

  it("gives a participant no organiser actions, only the rest as no and leaving", async () => {
    const user = userEvent.setup();
    const { onRejectUnvoted, onLeaveEvent } = renderHeader({ isOwner: false, unvotedCount: 1 });

    expect(screen.queryByRole("button", { name: "scheduler.finalize" })).not.toBeInTheDocument();
    expect(await openMenu(user)).toEqual(["scheduler.rejectUnvoted", "scheduler.leave"]);
    await user.click(screen.getByRole("menuitem", { name: "scheduler.rejectUnvoted" }));
    expect(onRejectUnvoted).toHaveBeenCalled();

    await openMenu(user);
    await user.click(screen.getByRole("menuitem", { name: "scheduler.leave" }));
    expect(onLeaveEvent).toHaveBeenCalled();
  });

  it("lets a participant leave a confirmed event, where there is nothing left to vote on", async () => {
    const user = userEvent.setup();
    renderHeader({ isOwner: false, activeEvent: finalized, events: [finalized] });

    expect(await openMenu(user)).toEqual(["scheduler.leave"]);
  });

  it("shows the confirmed date and lets the organiser reopen voting, on desktop and on a phone", async () => {
    const user = userEvent.setup();
    const { onReopenClick } = renderHeader({ activeEvent: finalized, events: [finalized], unvotedCount: 0 });

    expect(screen.getByText("scheduler.confirmedDate")).toBeInTheDocument();
    expect(screen.queryByText("scheduler.deadline")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "actions.reopenVoting" }));
    expect(onReopenClick).toHaveBeenCalled();
  });

  it("shows the confirmed date as a card on a phone", () => {
    mockIsMobile = true;
    renderHeader({ activeEvent: finalized, events: [finalized] });

    expect(screen.getByText("scheduler.confirmed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "actions.reopenVoting" })).toBeInTheDocument();
  });

  it("renders a skeleton while loading and the empty title without events", () => {
    renderHeader({ isEventsLoading: true, activeEvent: null, events: [] });
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("offers only a new event when there is none", async () => {
    const user = userEvent.setup();
    const { onCreateEventClick } = renderHeader({ activeEvent: null, events: [] });

    expect(screen.getByRole("heading", { name: "hub.noEvents" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "hub.addEvent" }));
    expect(onCreateEventClick).toHaveBeenCalled();
  });
});
