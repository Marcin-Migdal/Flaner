import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@flaner/test-utils";
import type { SchedulerEvent } from "../../api/events/types";
import type { ParticipantResult } from "../../api/participants";
import { AvailabilityGridView } from "./AvailabilityGridView";

let mockIsMobile = false;

vi.mock("@flaner/shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@flaner/shared/hooks")>();
  return { ...actual, useIsMobile: () => mockIsMobile };
});

const event: SchedulerEvent = {
  isFinalized: false,
  id: "evt-grid",
  name: "Sprint Planning",
  description: "",
  creatorId: "user-2",
  participants: ["user-2", "user-1", "user-3"],
  proposedDates: [
    { start: "2026-07-10", end: "2026-07-10", color: "blue", votes: { "user-1": "yes", "user-2": "maybe", "user-3": "no" } },
    { start: "2026-07-15", end: "2026-07-17", color: "teal", votes: { "user-2": "yes" } },
  ],
  createdAt: 1,
  updatedAt: 1,
};

const profiles: ParticipantResult[] = [
  { id: "user-1", name: "Alice", type: "user", username: "alice", usernameLower: "alice" },
  { id: "user-2", name: "Bob", type: "user", username: "bob", usernameLower: "bob" },
];

const renderGrid = (props: Partial<Parameters<typeof AvailabilityGridView>[0]> = {}) => {
  const onVoteSlot = vi.fn().mockResolvedValue(undefined);
  renderWithProviders(
    <AvailabilityGridView
      event={event}
      participantsProfiles={profiles}
      currentUserId="user-1"
      onVoteSlot={onVoteSlot}
      toolbar={<button type="button">toolbar</button>}
      {...props}
    />,
  );
  return onVoteSlot;
};

describe("AvailabilityGridView", () => {
  beforeEach(() => {
    mockIsMobile = false;
  });

  it("shows the dates, the user's row first and who has not voted", () => {
    renderGrid();

    expect(screen.getByText("scheduler.grid.title")).toBeInTheDocument();
    expect(screen.getByText(/scheduler\.grid\.missingMine/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "toolbar" })).toBeInTheDocument();

    const rows = screen.getAllByRole("rowheader").map((cell) => cell.textContent);
    // The user first, then the event's order (a missing profile shows its id), then the summary
    expect(rows[0]).toMatch(/Alice/);
    expect(rows[1]).toMatch(/Bob/);
    expect(rows[2]).toMatch(/user-3/);
    expect(rows[3]).toBe("scheduler.grid.canCome");
    expect(screen.getByText("scheduler.grid.leading")).toBeInTheDocument();
    expect(screen.getAllByText("scheduler.grid.ofTotal")).toHaveLength(2);
  });

  it("votes and withdraws a vote with the user's buttons", async () => {
    const user = userEvent.setup();
    const onVoteSlot = renderGrid();

    const buttons = screen.getAllByRole("button", { name: /voting\.voteMaybe/ });
    await user.click(buttons[1]);
    expect(onVoteSlot).toHaveBeenCalledWith(1, "maybe");

    const pressed = screen.getAllByRole("button", { pressed: true });
    expect(pressed).toHaveLength(1);
    await user.click(pressed[0]);
    expect(onVoteSlot).toHaveBeenLastCalledWith(0, null);
  });

  it("shows a confirmed event read-only, its date marked", () => {
    renderGrid({ event: { ...event, isFinalized: true, finalizedSlotKey: "2026-07-15_2026-07-17" } });

    expect(screen.queryByRole("button", { pressed: false })).not.toBeInTheDocument();
    expect(screen.getByText("scheduler.confirmed")).toBeInTheDocument();
    expect(screen.queryByText(/scheduler\.grid\.missingMine/)).not.toBeInTheDocument();
  });

  it("shows one block per date on a phone, others' votes on their avatars", async () => {
    mockIsMobile = true;
    const user = userEvent.setup();
    const onVoteSlot = renderGrid();

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByText(/scheduler\.grid\.missingShort/)).toBeInTheDocument();
    const blocks = within(screen.getByRole("list", { name: "scheduler.views.grid" })).getAllByRole("listitem");
    // Two date blocks, each with the two other people
    expect(blocks.filter((block) => block.parentElement?.getAttribute("aria-label") === "scheduler.views.grid")).toHaveLength(2);
    expect(screen.getAllByRole("img", { name: "scheduler.grid.voteOf" })).toHaveLength(4);

    await user.click(screen.getAllByRole("button", { name: /voting\.voteNo/ })[0]);
    expect(onVoteSlot).toHaveBeenCalledWith(0, "no");
  });

  it("shows a non-participant's view without vote buttons", () => {
    renderGrid({ currentUserId: undefined });

    expect(screen.queryByRole("button", { name: /voting\./ })).not.toBeInTheDocument();
  });
});
