import { useEffect, useState } from "react";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { loadRemote } from "@module-federation/runtime";
import type { WaitingAnswer, WaitingItem, WaitingItemsProps } from "@flaner/shared/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as DashboardsApi from "../../api/dashboards";
import type { DashboardArrangement } from "../../api/dashboards";
import en from "../../../public/locales/en/common.json";
import pl from "../../../public/locales/pl/common.json";
import enUi from "../../../public/locales/en/ui.json";
// Loaded once before the tests: the first import compiles all of Start, which on a slow CI runner takes longer than a
// test may. The tests import it again after `vi.resetModules()`, already compiled.
import "@flaner/test-utils";
import "./StartView";

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));
vi.mock("@flaner/shared/utils", async () => ({ ...(await vi.importActual("@flaner/shared/utils")), logError }));
vi.mock("@module-federation/runtime", () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }));

/** The only widget on the dashboard: 3 × 3 on a desktop, one phone column 3 rows high */
const ARRANGEMENT: DashboardArrangement = {
  widgets: [{ id: "waiting", phone: { x: 0, y: 0, w: 1, h: 3 }, desktop: { x: 0, y: 0, w: 3, h: 3 } }],
  quickActions: [],
};
vi.mock("../../api/dashboards", (): typeof DashboardsApi => ({
  getDashboard: () => Promise.resolve({ arrangement: ARRANGEMENT }),
  getDashboardFromDevice: () => Promise.resolve({ arrangement: ARRANGEMENT }),
  subscribeToDashboard: () => () => {},
  saveDashboardArrangement: () => Promise.resolve(),
  dismissWidgets: () => Promise.resolve(),
}));

const answered = vi.fn<(id: string, answer: string, uid: string) => Promise<void>>();
const answer = (id: string, kind: string): WaitingAnswer => (me) => answered(id, kind, me.uid);
const request = (name: string, date: number, overrides: Partial<WaitingItem> = {}): WaitingItem => ({
  id: name,
  kind: "invitation",
  leading: { avatar: { name } },
  title: name,
  description: `About ${name}`,
  date,
  to: `/community/${name}`,
  action: { type: "answer", accept: answer(name, "accept"), decline: answer(name, "decline") },
  ...overrides,
});
const requests = (count: number) => Array.from({ length: count }, (_, index) => request(`person-${index}`, count - index));

/** The apps' modules in place of the remotes'; `reports` are their listeners */
type App = "community" | "planning";
const reports: Partial<Record<App, (items: WaitingItem[] | undefined) => void>> = {};
const report = (items: WaitingItem[] | undefined, app: App = "community") => reports[app]?.(items);
const itemsModule = (initial: WaitingItem[] | undefined, app: App) => {
  const Items = ({ onItemsChange }: WaitingItemsProps) => {
    const [items, setItems] = useState(initial);
    useEffect(() => {
      reports[app] = setItems;
      onItemsChange?.(items);
    }, [items, onItemsChange]);
    return null;
  };
  return { default: Items };
};
/** What each app answers: its items, `undefined` while it does not know them yet, or an error of its module */
const serve = (answers: Partial<Record<App, WaitingItem[] | Error | undefined>>) =>
  vi.mocked(loadRemote).mockImplementation((path) => {
    const app = path.startsWith("planning") ? "planning" : "community";
    const answer = app in answers ? answers[app] : [];
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(itemsModule(answer, app));
  });

const renderStart = async (lng = "en") => {
  vi.resetModules();
  const { createMockUser, createTestI18n, renderWithProviders } = await import("@flaner/test-utils");
  const { StartView } = await import("./StartView");
  const i18nInstance = createTestI18n({ en: { common: en, ui: enUi }, pl: { common: pl } });
  void i18nInstance.changeLanguage(lng);
  renderWithProviders(<StartView />, { i18nInstance, user: createMockUser({ uid: "me" }) });
  return screen.findByRole("region", { name: lng === "pl" ? "Czeka na Ciebie" : "Waiting for you" });
};

const rows = (widget: HTMLElement) => within(widget).queryAllByRole("listitem").map(({ textContent }) => textContent);

/** What each row starts with, without the initials of an avatar */
const names = (widget: HTMLElement) => rows(widget).map((row) => row?.split("About")[0].replace(/^[A-Z]{2}/, ""));

describe("StartView: Waiting for you", () => {
  beforeEach(() => {
    delete reports.community;
    delete reports.planning;
    document.documentElement.style.fontSize = "16px";
    logError.mockClear();
    answered.mockReset().mockResolvedValue();
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1152);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.documentElement.style.fontSize = "";
  });

  it("lists what waits, the newest first, as many whole rows as fit, with the count of all in the header", async () => {
    serve({ community: [request("old", 1), ...requests(5).map((item) => ({ ...item, date: item.date + 1 }))] });
    const widget = await renderStart();

    await waitFor(() => expect(rows(widget)).toHaveLength(4));
    expect(rows(widget)[0]).toContain("person-0About person-0");
    expect(rows(widget).join()).not.toContain("old");
    expect(within(widget).getByLabelText("6 waiting")).toHaveTextContent("6");
    expect(within(widget).getByRole("link", { name: /person-1/ })).toHaveAttribute("href", "/community/person-1");
  });

  it("puts the actions under the text in a narrow widget, so fewer rows fit", async () => {
    // One column of a phone's dashboard
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.closest("[role=region]") ? 139 : 343;
    });
    serve({ community: requests(5) });
    const widget = await renderStart();

    await waitFor(() => expect(rows(widget)).toHaveLength(2));
    expect(within(widget).getByRole("button", { name: "Accept: person-0" })).toBeInTheDocument();
  });

  it("answers in the row as the signed-in user, and drops the row when the app reports it gone", async () => {
    const user = userEvent.setup();
    let finish = () => {};
    answered.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    serve({ community: [request("kasia", 2), request("tomek", 1)] });
    const widget = await renderStart();

    await user.click(await within(widget).findByRole("button", { name: "Accept: kasia" }));
    expect(answered).toHaveBeenCalledWith("kasia", "accept", "me");
    expect(within(widget).getByRole("button", { name: "Decline: kasia" })).toBeDisabled();
    expect(within(widget).getByRole("button", { name: "Decline: tomek" })).toBeEnabled();

    await act(async () => {
      finish();
      report([request("tomek", 1)]);
    });
    expect(rows(widget)).toHaveLength(1);
    expect(within(widget).getByLabelText("1 waiting")).toBeInTheDocument();

    await user.click(within(widget).getByRole("button", { name: "Decline: tomek" }));
    expect(answered).toHaveBeenLastCalledWith("tomek", "decline", "me");
  });

  it("shows one button that leads to the details, and a sum, when the app says so", async () => {
    const vote = request("trip", 2, { action: { type: "open", label: "Vote" }, leading: { Icon: () => <svg data-testid="trip-icon" /> } });
    serve({ community: [vote, request("ola pays back", 1, { amount: "84.50 zł" })] });
    const widget = await renderStart();

    expect(await within(widget).findByRole("button", { name: "Vote" })).toBeInTheDocument();
    expect(within(widget).getByTestId("trip-icon")).toBeInTheDocument();
    expect(within(widget).getByText("84.50 zł")).toBeInTheDocument();
    expect(within(widget).getByRole("button", { name: "Accept: ola pays back 84.50 zł" })).toBeInTheDocument();
  });

  it.each([
    ["en", "Nothing is waiting for you"],
    ["pl", "Nic na Ciebie nie czeka"],
  ])("stays in place and says so when nothing waits (%s)", async (lng, message) => {
    serve({ community: [] });
    const widget = await renderStart(lng);

    expect(await within(widget).findByText(message)).toBeInTheDocument();
    expect(within(widget).queryByLabelText(/waiting|czeka/)).not.toBeInTheDocument();
  });

  it("shows the skeleton until the app has answered", async () => {
    serve({ community: undefined });
    const widget = await renderStart();
    expect(widget.querySelector("[data-slot=skeleton]")).toBeInTheDocument();

    await waitFor(() => expect(loadRemote).toHaveBeenCalled());
    await act(async () => report(requests(1)));
    await waitFor(() => expect(rows(widget)).toHaveLength(1));
    expect(widget.querySelector("[data-slot=skeleton]")).not.toBeInTheDocument();
  });

  it("does not take an empty answer for the truth while offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    serve({ community: [] });
    const widget = await renderStart();

    expect(await within(widget).findByText("Not available offline", undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(within(widget).queryByText("Nothing is waiting for you")).not.toBeInTheDocument();
  });

  it("when no app could be loaded, fails as a whole, reports each app and loads them again on a retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    serve({ community: new TypeError("Failed to fetch"), planning: new TypeError("Failed to fetch") });
    const widget = await renderStart();

    expect(await within(widget).findByText("Could not load")).toBeInTheDocument();
    serve({ community: requests(2) });
    await userEvent.click(within(widget).getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(rows(widget)).toHaveLength(2));
    expect(logError).toHaveBeenCalledWith("widget", expect.objectContaining({ name: "RemoteLoadError" }), {
      operation: "waiting",
      tags: { widget: "waiting", remote: "community" },
    });
  });

  describe("one of the two apps", () => {
    const PARTIAL = "Not everything could be loaded";
    const retry = (widget: HTMLElement) => within(widget).getByRole("button", { name: "Try again" });

    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
    afterEach(() => vi.useRealTimers());

    it("orders the items of both apps together: closing votes with the time left first, then the newest", async () => {
      const soon = new Date(Date.now() + 20.5 * 3_600_000).getTime();
      const vote = request("trip", 1, { deadline: soon, action: { type: "open", label: "Vote" } });
      serve({ community: [request("kasia", 3), request("tomek", 1)], planning: [request("ola", 2), vote] });
      const widget = await renderStart();

      await waitFor(() => expect(rows(widget)).toHaveLength(4));
      expect(names(widget)).toEqual(["trip20 h leftVote", "kasia", "ola", "tomek"]);
      expect(within(widget).getByLabelText("4 waiting")).toBeInTheDocument();
    });

    it("failed: shows what the other has, says so, and a retry adds the late rows at the bottom", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const error = new TypeError("Failed to fetch");
      serve({ community: [request("kasia", 1)], planning: error });
      const widget = await renderStart();

      expect(await within(widget).findByText(PARTIAL)).toBeInTheDocument();
      expect(rows(widget)).toHaveLength(1);
      expect(within(widget).getByLabelText("1 waiting")).toBeInTheDocument();
      expect(logError).toHaveBeenCalledTimes(1);
      expect(logError).toHaveBeenCalledWith("widget", expect.objectContaining({ name: "RemoteLoadError" }), {
        operation: "waiting",
        tags: { widget: "waiting", remote: "planning" },
      });

      serve({ planning: [request("ola", 5), request("jan", 6)] });
      await userEvent.click(retry(widget));

      await waitFor(() => expect(rows(widget)).toHaveLength(3));
      expect(names(widget)).toEqual(["kasia", "jan", "ola"]);
      expect(within(widget).queryByText(PARTIAL)).not.toBeInTheDocument();
    });

    it("silent: the skeleton stays for 8 s, then the list shows, and late rows are added at the bottom", async () => {
      serve({ community: requests(2), planning: undefined });
      const widget = await renderStart();
      await waitFor(() => expect(reports.planning).toBeDefined());
      await act(() => vi.advanceTimersByTimeAsync(7000));
      expect(widget.querySelector("[data-slot=skeleton]")).toBeInTheDocument();
      expect(rows(widget)).toHaveLength(0);

      await act(() => vi.advanceTimersByTimeAsync(1500));
      expect(rows(widget)).toHaveLength(2);
      expect(within(widget).getByText(PARTIAL)).toBeInTheDocument();

      await act(async () => report([request("trip", 99)], "planning"));
      expect(rows(widget).at(-1)).toContain("trip");
      expect(within(widget).queryByText(PARTIAL)).not.toBeInTheDocument();
    });

    it("failed with nothing in the other: does not say that nothing is waiting", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      serve({ community: [], planning: new TypeError("Failed to fetch") });
      const widget = await renderStart();

      expect(await within(widget).findByText(PARTIAL)).toBeInTheDocument();
      expect(within(widget).queryByText("Nothing is waiting for you")).not.toBeInTheDocument();

      serve({});
      await userEvent.click(retry(widget));
      expect(await within(widget).findByText("Nothing is waiting for you")).toBeInTheDocument();
    });

    it("failed without a connection: loads again by itself once it is back", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      serve({ community: requests(1), planning: new TypeError("Failed to fetch") });
      const widget = await renderStart();
      await within(widget).findByText(PARTIAL);

      serve({ planning: [request("ola", 5)] });
      act(() => void window.dispatchEvent(new Event("online")));

      await waitFor(() => expect(rows(widget)).toHaveLength(2));
    });

    it("silent after an offline start: back online the skeleton waits for both again", async () => {
      const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      serve({ community: [], planning: [] });
      const widget = await renderStart();
      await within(widget).findByText("Not available offline", undefined, { timeout: 3000 });

      // Start asks the queries again, so both apps are loading
      onLine.mockReturnValue(true);
      await act(async () => {
        report(undefined);
        report(undefined, "planning");
        window.dispatchEvent(new Event("online"));
      });
      await act(async () => report([request("kasia", 1)]));
      expect(rows(widget)).toHaveLength(0);
      expect(within(widget).queryByText(PARTIAL)).not.toBeInTheDocument();
      expect(widget.querySelector("[data-slot=skeleton]")).toBeInTheDocument();

      await act(async () => report([request("trip", 2)], "planning"));
      expect(names(widget)).toEqual(["trip", "kasia"]);
      expect(within(widget).queryByText(PARTIAL)).not.toBeInTheDocument();
    });

    it("failed in a narrow widget: a short text, and the row still has its place", async () => {
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
        return this.closest("[role=region]") ? 139 : 343;
      });
      vi.spyOn(console, "error").mockImplementation(() => {});
      serve({ community: requests(3), planning: new TypeError("Failed to fetch") });
      const widget = await renderStart("pl");

      expect(await within(widget).findByText("Niepełna lista")).toBeInTheDocument();
      expect(rows(widget)).toHaveLength(1);
    });
  });

  describe("the full list", () => {
    const vote = (name: string, date: number) => request(name, date, { kind: "event", action: { type: "open", label: "Vote" } });
    const settlement = (name: string, date: number) => request(name, date, { kind: "settlement", amount: "€5.00" });
    const openAll = async (widget: HTMLElement, name: string | RegExp = "Waiting for you") => {
      await userEvent.click(await within(widget).findByRole("button", { name }));
      return screen.findByRole("dialog", { name: "Waiting for you" });
    };
    const chips = (container: HTMLElement) =>
      within(container)
        .queryAllByRole("button", { pressed: false })
        .concat(within(container).queryAllByRole("button", { pressed: true }))
        .filter((button) => button.hasAttribute("aria-pressed"))
        .map(({ textContent }) => textContent);
    const pressed = (container: HTMLElement) => within(container).getByRole("button", { pressed: true });

    it("opens from the title and from All (N), which shows while the list does not fit, with every item in it", async () => {
      serve({ community: requests(9) });
      const widget = await renderStart();
      const list = await openAll(widget, "All (9)");

      expect(rows(list)).toHaveLength(9);
      expect(within(list).getByLabelText("9 waiting")).toBeInTheDocument();
      expect(chips(list)).toEqual([]);

      await userEvent.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      // Not on "All (N)": it may be gone once the list has been dealt with
      await waitFor(() => expect(within(widget).getByRole("button", { name: "Waiting for you" })).toHaveFocus());

      await act(async () => report(requests(4)));
      expect(within(widget).queryByRole("button", { name: /^All/ })).not.toBeInTheDocument();
      expect(rows(await openAll(widget))).toHaveLength(4);
    });

    it("answers as the widget does, and an answered item is gone from both", async () => {
      let finish = () => {};
      answered.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      serve({ community: [request("kasia", 2), request("tomek", 1)] });
      const widget = await renderStart();
      const list = await openAll(widget);

      await userEvent.click(within(list).getByRole("button", { name: "Decline: kasia" }));
      expect(answered).toHaveBeenCalledWith("kasia", "decline", "me");

      // Still being answered after the window has closed: the widget's own row cannot answer it again
      await userEvent.keyboard("{Escape}");
      expect(within(widget).getByRole("button", { name: "Accept: kasia" })).toBeDisabled();
      expect(within(widget).getByRole("button", { name: "Accept: tomek" })).toBeEnabled();

      const reopened = await openAll(widget);
      await act(async () => {
        finish();
        report([request("tomek", 1)]);
      });
      expect(names(reopened)).toEqual(["tomek"]);
      await userEvent.keyboard("{Escape}");
      expect(names(widget)).toEqual(["tomek"]);
    });

    it("filters by the kinds that wait, and goes back to all once the chosen kind is dealt with", async () => {
      const others = [request("kasia", 5), settlement("ola", 3)];
      serve({ community: others, planning: [vote("trip", 4)] });
      const widget = await renderStart();
      const list = await openAll(widget);
      expect(within(list).getByRole("group", { name: "Show" })).toBeInTheDocument();
      expect(chips(list).sort()).toEqual(["All (3)", "Events (1)", "Invitations and requests (1)", "Settlements (1)"]);
      expect(pressed(list)).toHaveTextContent("All (3)");

      await userEvent.click(within(list).getByRole("button", { name: "Events (1)" }));
      expect(rows(list)).toHaveLength(1);
      expect(rows(list)[0]).toContain("trip");

      await act(async () => report([], "planning"));
      expect(pressed(list)).toHaveTextContent("All (2)");
      expect(rows(list)).toHaveLength(2);

      // Does not come back on its own with the next item of that kind
      await act(async () => report([vote("dinner", 6)], "planning"));
      expect(pressed(list)).toHaveTextContent("All (3)");
    });

    it("has no filters for one kind, and says that nothing waits after the last answer", async () => {
      serve({ community: [request("kasia", 5)], planning: [vote("trip", 4)] });
      const widget = await renderStart();
      const list = await openAll(widget);
      await userEvent.click(within(list).getByRole("button", { name: "Events (1)" }));

      await act(async () => report([]));
      expect(chips(list)).toEqual([]);
      expect(rows(list)).toHaveLength(1);

      await act(async () => report([], "planning"));
      expect(within(list).getByText("Nothing is waiting for you")).toBeInTheDocument();
      expect(within(list).queryByLabelText(/waiting$/)).not.toBeInTheDocument();
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(within(widget).getByRole("button", { name: "Waiting for you" })).toHaveFocus());
    });

    it("shows everything again each time it opens", async () => {
      serve({ community: requests(9), planning: [vote("trip", 99)] });
      const widget = await renderStart();
      const list = await openAll(widget);
      await userEvent.click(within(list).getByRole("button", { name: "Events (1)" }));
      expect(rows(list)).toHaveLength(1);
      await userEvent.keyboard("{Escape}");

      expect(rows(await openAll(widget))).toHaveLength(10);
    });

    it("gives the focus back to the title also when it is closed during a retry with nothing listed", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      serve({ community: [], planning: new TypeError("Failed to fetch") });
      const widget = await renderStart();
      const list = await openAll(widget);
      serve({ community: [], planning: undefined });
      await userEvent.click(within(list).getByRole("button", { name: "Try again" }));
      await userEvent.keyboard("{Escape}");

      await waitFor(() => expect(document.activeElement?.textContent).toBe("Waiting for you"));
    });

    it("puts the actions under the text on a very narrow phone", async () => {
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
        return this.closest("[role=dialog]") ? 248 : 1152;
      });
      serve({ community: requests(2) });
      const list = await openAll(await renderStart());
      // The avatar goes away with them
      expect(rows(list)[0]).toMatch(/^person-0/);
    });

    it("says when a part is missing, and loads it on a retry", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      serve({ community: [request("kasia", 1)], planning: new TypeError("Failed to fetch") });
      const widget = await renderStart();
      const list = await openAll(widget);
      expect(within(list).getByText("Not everything could be loaded")).toBeInTheDocument();

      serve({ planning: [vote("trip", 4)] });
      await userEvent.click(within(list).getByRole("button", { name: "Try again" }));
      await waitFor(() => expect(rows(list)).toHaveLength(2));
      expect(within(list).queryByText("Not everything could be loaded")).not.toBeInTheDocument();
    });

    describe("filters in the widget", () => {
      const place = ARRANGEMENT.widgets[0].desktop;
      afterEach(() => void Object.assign(place, { w: 3, h: 3 }));
      const items = { community: requests(6), planning: [vote("trip", 99)] };

      it.each([
        ["medium, 4 rows", { w: 3, h: 4 }, true],
        ["large, 4 rows", { w: 4, h: 4 }, true],
        ["medium, 3 rows", { w: 3, h: 3 }, false],
        ["small, 8 rows", { w: 2, h: 8 }, false],
      ])("%s", async (_, size, hasFilters) => {
        Object.assign(place, size);
        serve(items);
        const widget = await renderStart();
        await within(widget).findByLabelText("7 waiting");
        expect(within(widget).queryByRole("group", { name: "Show" }) !== null).toBe(hasFilters);
      });

      it("take their room from the rows, and choose on their own, not for the full list", async () => {
        // 4 rows leave 304 px: 6 rows of 48 px without the filters
        Object.assign(place, { h: 4 });
        vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(44);
        serve(items);
        const widget = await renderStart();
        await waitFor(() => expect(rows(widget)).toHaveLength(5));

        await userEvent.click(within(widget).getByRole("button", { name: "Events (1)" }));
        expect(rows(widget)).toHaveLength(1);
        expect(within(widget).getByLabelText("7 waiting")).toBeInTheDocument();

        // The first one is in the header, the other is the filter
        await userEvent.click(within(widget).getAllByRole("button", { name: "All (7)" })[0]);
        const list = await screen.findByRole("dialog", { name: "Waiting for you" });
        expect(rows(list)).toHaveLength(7);
      });
    });
  });

  it("has a plain title and no count while editing", async () => {
    serve({ community: requests(9) });
    const widget = await renderStart();
    await within(widget).findByLabelText("9 waiting");
    expect(within(widget).getByRole("heading", { name: "Waiting for you" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(within(widget).queryByLabelText("9 waiting")).not.toBeInTheDocument();
    expect(within(widget).queryByRole("button", { name: "Waiting for you" })).not.toBeInTheDocument();
    expect(within(widget).queryByRole("button", { name: /^All/ })).not.toBeInTheDocument();
  });
});
