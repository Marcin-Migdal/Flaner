import { Component, type ReactNode } from "react";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import type { WidgetProps } from "@flaner/shared/types";
import en from "../../../public/locales/en/planning.json";
import pl from "../../../public/locales/pl/planning.json";
import * as eventsApi from "../../api/events/endpoints";
import type { SchedulerEvent } from "../../api/events/types";
import { CalendarWidget } from "./CalendarWidget";

// The real form is covered by its own spec
vi.mock("../EventModal", () => ({
  EventModal: ({ isOpen }: { isOpen?: boolean }) => (isOpen ? <div role="dialog" aria-label="Create event" /> : null),
}));
vi.mock("../../api/events/endpoints", () => ({
  getUserSchedulerEvents: vi.fn(),
  subscribeToUserSchedulerEvents: vi.fn(() => vi.fn()),
}));

/** A finalized event, unless `overrides` say otherwise */
const event = (id: string, start: string, end = start, overrides: Partial<SchedulerEvent> = {}): SchedulerEvent => ({
  id,
  name: `Event ${id}`,
  description: "",
  creatorId: "user-1",
  participants: ["user-1", "user-2", "user-3", "user-4", "user-5"],
  proposedDates: [
    { start: "2026-12-25", end: "2026-12-25", color: "pink" },
    { start, end, color: "blue" },
  ],
  isFinalized: true,
  finalizedSlotKey: `${start}_${end}`,
  createdAt: 1,
  updatedAt: 1,
  ...overrides,
});

/** An event of five people without a date, on which the first `votedCount` of them (user-1 is the first) voted */
const voting = (id: string, votedCount: number, overrides: Partial<SchedulerEvent> = {}) => {
  const votes = Object.fromEntries(Array.from({ length: votedCount }, (_, index) => [`user-${index + 1}`, "yes" as const]));
  return event(id, "2027-01-05", "2027-01-05", {
    creatorId: "user-2",
    isFinalized: false,
    finalizedSlotKey: undefined,
    endDate: "2026-12-28",
    proposedDates: [{ start: "2027-01-05", end: "2027-01-05", color: "blue", votes }],
    ...overrides,
  });
};

const upcoming = [
  event("games", "2027-01-02"),
  event("dinner", "2027-01-08"),
  event("ski", "2027-01-16", "2027-01-18"),
  event("birthday", "2027-01-30"),
  event("concert", "2027-02-13"),
];

// Content heights Start passes: 3 desktop rows and 2 phone rows
const DESKTOP_3_ROWS = 13;
const PHONE_2_ROWS = 6.75;
// The large widget: 6 desktop rows, and 4 to 6 phone rows
const DESKTOP_6_ROWS = 31;
const PHONE_4_ROWS = 18.25;
const PHONE_5_ROWS = 24;
const PHONE_6_ROWS = 29.75;

const renderWidget = (events: SchedulerEvent[], props: WidgetProps = {}, lng = "en") => {
  vi.mocked(eventsApi.getUserSchedulerEvents).mockResolvedValue(events);
  const i18n = createTestI18n({ en: { planning: en }, pl: { planning: pl } });
  void i18n.changeLanguage(lng);
  return renderWithProviders(<CalendarWidget size="medium" contentHeight={DESKTOP_3_ROWS} {...props} />, {
    i18nInstance: i18n,
    user: createMockUser({ uid: "user-1" }),
  });
};

const rows = async () => (await screen.findAllByRole("listitem")).map((row) => row.textContent);

describe("CalendarWidget", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 12), toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists the next finalized events, the nearest first, with the date, the number of people and the days left", async () => {
    renderWidget([
      event("ski", "2027-01-16", "2027-01-18"),
      event("newyear", "2026-12-30", "2027-01-02", { participants: ["user-1"] }),
      event("games", "2027-01-02"),
      event("voting", "2026-12-28", "2026-12-28", { isFinalized: false, finalizedSlotKey: undefined }),
      event("past", "2026-12-23"),
    ]);

    expect(await rows()).toEqual([
      "30DecEvent newyear30 Dec – 2 Jan · 1 personin 6 days",
      "2JanEvent gamesSat · 5 peoplein 9 days",
      "16JanEvent ski16–18 Jan · 5 peoplein 23 days",
    ]);
  });

  it("opens exactly the clicked event", async () => {
    renderWidget(upcoming);

    expect(await screen.findByRole("link", { name: /event dinner/i })).toHaveAttribute("href", "/planning/scheduling#dinner");
  });

  it("puts an event under way first and keeps it until the end of its last day", async () => {
    renderWidget([
      event("today", "2026-12-24"),
      event("tomorrow", "2026-12-25"),
      event("trip", "2026-12-20", "2026-12-27"),
      event("ending", "2026-12-22", "2026-12-24"),
      event("over", "2026-12-20", "2026-12-23"),
    ]);

    expect(await rows()).toEqual([
      "20DecEvent tripuntil Sunday · 5 peopleOngoing",
      "22DecEvent endingends today · 5 peopleOngoing",
      "24DecEvent todayThu · 5 peopletoday",
      "25DecEvent tomorrowFri · 5 peopletomorrow",
    ]);
  });

  it("names the last day by its date when it is a week or more away", async () => {
    renderWidget([event("trip", "2026-12-20", "2026-12-31")]);

    expect(await rows()).toEqual(["20DecEvent tripuntil 31 Dec · 5 peopleOngoing"]);
  });

  it("shows whole rows only and reports the length of the whole list while it does not fit", async () => {
    const onHeaderChange = vi.fn();
    const { rerender } = renderWidget(upcoming, { onHeaderChange });

    expect(await rows()).toHaveLength(4);
    expect(onHeaderChange).toHaveBeenLastCalledWith({ allCount: 5 });

    rerender(<CalendarWidget size="medium" contentHeight={19} onHeaderChange={onHeaderChange} />);
    expect(await rows()).toHaveLength(5);
    expect(onHeaderChange).toHaveBeenLastCalledWith({});
  });

  it("small: the next event alone at the lowest height, further ones as rows when it is higher", async () => {
    const onHeaderChange = vi.fn();
    const { rerender } = renderWidget(upcoming, { size: "small", contentHeight: PHONE_2_ROWS, onHeaderChange });

    const next = await screen.findByRole("link");
    expect(next).toHaveTextContent("2JanEvent gamesSat · 5 peoplein 9 days");
    expect(next).toHaveAttribute("href", "/planning/scheduling#games");
    expect(onHeaderChange).toHaveBeenLastCalledWith({ allCount: 5 });

    rerender(<CalendarWidget size="small" contentHeight={DESKTOP_3_ROWS} />);
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/planning/scheduling#games",
      "/planning/scheduling#dinner",
      "/planning/scheduling#ski",
    ]);
  });

  it("small: says that the next event is under way", async () => {
    renderWidget([event("trip", "2026-12-23", "2026-12-27")], { size: "small" });

    expect(await screen.findByRole("link")).toHaveTextContent("23DecEvent tripuntil Sunday · 5 peopleunder way");
  });

  it("speaks Polish", async () => {
    renderWidget(
      [
        event("trip", "2026-12-20", "2026-12-27"),
        event("games", "2027-01-02", "2027-01-02", { participants: ["user-1", "user-2"] }),
        event("ski", "2027-01-16", "2027-01-18"),
      ],
      {},
      "pl",
    );

    expect(await rows()).toEqual([
      "20gruEvent tripdo niedzieli · 5 osóbTrwa",
      "2styEvent gamessob. · 2 osobyza 9 dni",
      "16styEvent ski16–18 sty · 5 osóbza 23 dni",
    ]);
  });

  describe("large", () => {
    const setWidth = (width: number) => vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
    const list = (name?: string) => {
      const parent = name ? screen.getByRole("region", { name }) : document.body;
      return within(within(parent).getAllByRole("list")[0])
        .getAllByRole("listitem")
        .map((row) => row.querySelector("a")?.getAttribute("href")?.split("#")[1]);
    };
    const month = () => screen.queryByRole("grid");

    beforeEach(() => {
      document.documentElement.style.fontSize = "16px";
    });
    afterEach(() => {
      document.documentElement.style.fontSize = "";
      vi.restoreAllMocks();
    });

    it("wide: from 3 rows the month stands beside the events and takes none of their room", async () => {
      setWidth(730);
      const onHeaderChange = vi.fn();
      const { rerender } = renderWidget(upcoming, { size: "large", contentHeight: 7, onHeaderChange });
      expect(await rows()).toHaveLength(2);
      expect(month()).not.toBeInTheDocument();

      rerender(<CalendarWidget size="large" contentHeight={DESKTOP_3_ROWS} onHeaderChange={onHeaderChange} />);
      expect(list()).toHaveLength(4);
      expect(month()).toHaveAccessibleName("January 2027");
      expect(onHeaderChange).toHaveBeenLastCalledWith({ allCount: 5 });
    });

    it("fills up with two events, the month, voting in progress and then more events", async () => {
      setWidth(311);
      const events = [...upcoming, voting("trip", 3), voting("cooking", 2)];
      const { rerender } = renderWidget(events, { size: "large", contentHeight: PHONE_2_ROWS });
      expect(await rows()).toHaveLength(2);
      const resize = (contentHeight: number) => rerender(<CalendarWidget size="large" contentHeight={contentHeight} />);

      resize(PHONE_4_ROWS);
      expect(list()).toEqual(["games", "dinner"]);
      expect(month()).toBeInTheDocument();
      expect(screen.queryByRole("region")).not.toBeInTheDocument();

      resize(PHONE_5_ROWS);
      expect(list()).toEqual(["games", "dinner"]);
      expect(list("Voting in progress (2)")).toEqual(["cooking"]);

      resize(PHONE_6_ROWS);
      expect(list()).toEqual(["games", "dinner", "ski"]);
      expect(month()).toBeInTheDocument();
      expect(list("Voting in progress")).toEqual(["cooking", "trip"]);
    });

    it("leaves the month out where a month of six weeks does not fit", async () => {
      setWidth(311);
      renderWidget([event("may", "2027-05-15"), event("june", "2027-06-15")], { size: "large", contentHeight: PHONE_4_ROWS });

      expect(await rows()).toHaveLength(2);
      expect(month()).not.toBeInTheDocument();
    });

    it("marks the days of the next event's month: a day opens its event, or a short list when there are several", async () => {
      const user = userEvent.setup();
      setWidth(730);
      renderWidget([...upcoming, event("walk", "2027-01-17")], { size: "large", contentHeight: DESKTOP_6_ROWS });

      const grid = await screen.findByRole("grid");
      expect(within(grid).getAllByRole("link").map((day) => [day.textContent, day.getAttribute("href")])).toEqual([
        ["2", "/planning/scheduling#games"],
        ["8", "/planning/scheduling#dinner"],
        ["16", "/planning/scheduling#ski"],
        ["18", "/planning/scheduling#ski"],
        ["30", "/planning/scheduling#birthday"],
      ]);
      expect(within(grid).getByRole("link", { name: "2 January: Event games" })).toBeInTheDocument();

      await user.click(within(grid).getByRole("button", { name: "17 January: 2 events" }));
      const links = within(screen.getByRole("dialog", { name: "17 January" })).getAllByRole("link");
      expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
        ["Event ski16–18 Jan · 5 people", "/planning/scheduling#ski"],
        ["Event walkSun · 5 people", "/planning/scheduling#walk"],
      ]);
    });

    it("shows the current month for an event under way since an earlier one", async () => {
      setWidth(730);
      renderWidget([event("trip", "2026-11-28", "2026-12-27")], { size: "large", contentHeight: DESKTOP_3_ROWS });

      expect(await screen.findByRole("grid")).toHaveAccessibleName("December 2026");
    });

    it("lists only votes that need nothing from the user, with the number of votes and the deadline, the nearest first", async () => {
      setWidth(730);
      const slot = { start: "2027-01-05", end: "2027-01-05", color: "blue" } as const;
      renderWidget(
        [
          event("games", "2027-01-02"),
          voting("open-ended", 2, { endDate: undefined }),
          voting("later", 5, { endDate: "2027-01-03" }),
          voting("last-day", 1, { endDate: "2026-12-24" }),
          voting("own", 4, { creatorId: "user-1" }),
          // The user still has to vote on the slot added later
          voting("new-slot", 0, {
            proposedDates: [
              { ...slot, votes: { "user-1": "yes" } },
              { ...slot, start: "2027-01-06", end: "2027-01-06" },
            ],
          }),
          // A slot that has passed needs no vote
          voting("passed-slot", 0, {
            endDate: "2027-01-10",
            proposedDates: [
              { ...slot, start: "2026-12-20", end: "2026-12-20" },
              { ...slot, votes: { "user-1": "no" } },
            ],
          }),
          voting("not-voted", 0),
          voting("deadline-passed", 3, { endDate: "2026-12-23" }),
          voting("own-deadline-passed", 3, { creatorId: "user-1", endDate: "2026-12-23" }),
          voting("own-to-choose", 5, { creatorId: "user-1" }),
          voting("all-passed", 0, { proposedDates: [{ ...slot, start: "2026-12-20", end: "2026-12-20", votes: { "user-1": "yes" } }] }),
        ],
        { size: "large", contentHeight: DESKTOP_6_ROWS },
      );

      const section = await screen.findByRole("region", { name: "Voting in progress" });
      expect(within(section).getAllByRole("listitem").map((row) => row.textContent)).toEqual([
        "Event deadline-passed3 of 5 voted · until 23 Dec",
        "Event last-day1 of 5 voted · until 24 Dec",
        "Event own4 of 5 voted · until 28 Dec",
        "Event later5 of 5 voted · until 3 Jan",
        "Event passed-slot1 of 5 voted · until 10 Jan",
        "Event open-ended2 of 5 voted",
      ]);
      expect(within(section).getAllByRole("link")[0]).toHaveAttribute("href", "/planning/scheduling#deadline-passed");
    });

    it("without a dated event lists the votes under the sentence, or only counts them when they do not fit", async () => {
      const events = [voting("trip", 3), voting("cooking", 2)];
      const { rerender } = renderWidget(events, { size: "large", contentHeight: DESKTOP_3_ROWS });
      expect(await screen.findByText("No events with a date")).toBeInTheDocument();
      expect(list("Voting in progress")).toEqual(["cooking", "trip"]);
      expect(month()).not.toBeInTheDocument();

      rerender(<CalendarWidget size="large" contentHeight={PHONE_2_ROWS} />);
      expect(screen.getByText("No events with a date. 2 in voting")).toBeInTheDocument();
      expect(screen.queryByRole("list")).not.toBeInTheDocument();
    });

    it("speaks Polish", async () => {
      setWidth(730);
      renderWidget([...upcoming, event("walk", "2027-01-17"), voting("trip", 3)], { size: "large", contentHeight: DESKTOP_6_ROWS }, "pl");

      expect(await screen.findByRole("region", { name: "Trwa głosowanie" })).toHaveTextContent("3 z 5 zagłosowało · do 28 gru");
      expect(month()).toHaveAccessibleName("styczeń 2027");
      expect(screen.getByRole("button", { name: "17 stycznia: 2 wydarzenia" })).toBeInTheDocument();
    });
  });

  it("small and medium: count the votes in progress when no event has a date", async () => {
    renderWidget([voting("trip", 3), voting("cooking", 2), voting("not-voted", 0)], { size: "small" });

    expect(await screen.findByText("No events with a date. 2 in voting")).toBeInTheDocument();
  });

  it("takes the count out of the header once no event has a date", async () => {
    const onHeaderChange = vi.fn();
    const { rerender, queryClient } = renderWidget(upcoming, { onHeaderChange });
    await rows();
    expect(onHeaderChange).toHaveBeenLastCalledWith({ allCount: 5 });

    act(() => queryClient.setQueriesData({ queryKey: [] }, [voting("trip", 3)]));
    rerender(<CalendarWidget onHeaderChange={onHeaderChange} />);
    expect(await screen.findByText("No events with a date. 1 in voting")).toBeInTheDocument();
    expect(onHeaderChange).toHaveBeenLastCalledWith({});
  });

  it("never used: offers the event form, which stays open when the new event arrives", async () => {
    const user = userEvent.setup();
    let onEvents: ((events: SchedulerEvent[]) => void) | undefined;
    vi.mocked(eventsApi.subscribeToUserSchedulerEvents).mockImplementationOnce((_uid, callback) => {
      onEvents = callback;
      return vi.fn();
    });
    renderWidget([]);

    expect(await screen.findByText("You have no events yet")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add an event" }));
    expect(await screen.findByRole("dialog", { name: "Create event" })).toBeInTheDocument();

    act(() => onEvents?.([voting("trip", 1)]));
    expect(await screen.findByText("No events with a date. 1 in voting")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Create event" })).toBeInTheDocument();
  });

  it("shows Start's skeleton while the events load", async () => {
    renderWidget(upcoming, { skeleton: <p>Skeleton</p> });

    expect(screen.getByText("Skeleton")).toBeInTheDocument();
    expect(await rows()).toHaveLength(4);
    expect(screen.queryByText("Skeleton")).not.toBeInTheDocument();
  });

  it("says in one sentence that no event has a date", async () => {
    renderWidget([event("voting", "2026-12-28", "2026-12-28", { isFinalized: false, finalizedSlotKey: undefined })]);

    expect(await screen.findByText("No events with a date")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("offline, does not claim that there are no events when none are saved on the device", async () => {
    const skeleton = <p>Skeleton</p>;
    const { rerender, queryClient } = renderWidget([], { skeleton, isOffline: true });
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(screen.getByText("Skeleton")).toBeInTheDocument();

    rerender(<CalendarWidget skeleton={skeleton} />);
    expect(screen.getByText("You have no events yet")).toBeInTheDocument();
  });

  it("offline, shows the events saved on the device", async () => {
    renderWidget(upcoming, { isOffline: true });

    expect(await rows()).toHaveLength(4);
  });

  it("throws when its events could not load, so that Start shows it, and marks the query as a widget's", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const onCaughtError = vi.fn();
    class Frame extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
      override state = { hasFailed: false };
      static getDerivedStateFromError() {
        return { hasFailed: true };
      }
      override render() {
        return this.state.hasFailed ? "Failed" : this.props.children;
      }
    }
    vi.mocked(eventsApi.getUserSchedulerEvents).mockRejectedValue(new Error("unavailable"));
    const { queryClient } = renderWithProviders(
      <Frame>
        <CalendarWidget />
      </Frame>,
      { user: createMockUser({ uid: "user-1" }), onCaughtError },
    );
    const meta = queryClient.getQueryCache().getAll()[0].meta;

    expect(await screen.findByText("Failed")).toBeInTheDocument();
    expect(onCaughtError).toHaveBeenCalledWith(expect.objectContaining({ message: "unavailable" }), expect.anything());
    expect(meta).toEqual({ widget: { id: "calendar", remote: "planning" } });
  });

  it("follows the events live", async () => {
    let onEvents: ((events: SchedulerEvent[]) => void) | undefined;
    vi.mocked(eventsApi.subscribeToUserSchedulerEvents).mockImplementation((_uid, callback) => {
      onEvents = callback;
      return vi.fn();
    });
    renderWidget([event("games", "2027-01-02")]);
    expect(await rows()).toHaveLength(1);

    act(() => onEvents?.(upcoming.slice(0, 2)));
    await waitFor(() => expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(2));
  });
});
