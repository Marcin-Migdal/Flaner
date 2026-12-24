import { Component, type ReactNode } from "react";
import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import type { WidgetProps } from "@flaner/shared/types";
import en from "../../../public/locales/en/planning.json";
import pl from "../../../public/locales/pl/planning.json";
import * as eventsApi from "../../api/events/endpoints";
import type { SchedulerEvent } from "../../api/events/types";
import { CalendarWidget } from "./CalendarWidget";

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
    expect(screen.getByText("No events with a date")).toBeInTheDocument();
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
