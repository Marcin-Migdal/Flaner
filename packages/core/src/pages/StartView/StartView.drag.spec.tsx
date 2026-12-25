import { loadRemote } from "@module-federation/runtime";
import type { WidgetProps } from "@flaner/shared/types";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as DashboardsApi from "../../api/dashboards";
import type { DashboardArrangement } from "../../api/dashboards";
import en from "../../../public/locales/en/common.json";
import pl from "../../../public/locales/pl/common.json";
// Loaded once before the tests: the first import compiles all of Start, which on a slow CI runner takes longer than a
// test may. The tests import it again after `vi.resetModules()`, already compiled.
import "@flaner/test-utils";
import "./StartView";
import "./components/DashboardGrid/DragLayer";

vi.mock("@module-federation/runtime", () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }));

const account = vi.hoisted(() => ({ save: vi.fn<(arrangement: DashboardArrangement) => Promise<void>>() }));
// Never edited, so the default: two rows of two medium widgets on a desktop
vi.mock("../../api/dashboards", (): typeof DashboardsApi => ({
  getDashboard: () => Promise.resolve({}),
  getDashboardFromDevice: () => Promise.reject(new Error("Not on this device")),
  subscribeToDashboard: () => () => {},
  saveDashboardArrangement: (_uid, arrangement) => account.save(arrangement),
  dismissWidgets: () => Promise.resolve(),
}));

/** Says how it is drawn and counts its own clicks, so a restarted widget shows */
const FakeWidget = ({ size, rows }: WidgetProps) => {
  const [clicks, setClicks] = useState(0);
  return <button type="button" onClick={() => setClicks(clicks + 1)}>{`${size}, ${rows} rows, ${clicks} clicks`}</button>;
};

/** All widgets of the default dashboard, under short names, though the catalogue does not have them all yet */
const NAMES: Record<string, string> = { waiting: "Waiting", calendar: "Calendar", splits: "Splits", "budget-summary": "Budget" };

const openStart = async () => {
  vi.resetModules();
  vi.doMock("../../widgetRegistry", async () => {
    const actual = await vi.importActual<typeof import("../../widgetRegistry")>("../../widgetRegistry");
    const [calendar] = actual.WIDGETS.filter(({ id }) => id === "calendar");
    const widgets = Object.entries(NAMES).map(([id, nameKey]) => actual.createWidgetEntry({ ...calendar, id, nameKey }));
    return { ...actual, WIDGETS: widgets, findWidget: (id: string) => widgets.find((widget) => widget.id === id) };
  });
  const { createMockUser, createTestI18n, renderWithProviders } = await import("@flaner/test-utils");
  const { StartView } = await import("./StartView");
  const i18nInstance = createTestI18n({ en: { common: en }, pl: { common: pl } });
  renderWithProviders(<StartView />, { i18nInstance, user: createMockUser() });
  await screen.findAllByText("medium, 3 rows, 0 clicks");
};

const widget = (name: string) => screen.getByRole("region", { name });
const user = userEvent.setup();
const click = (name: string) => user.click(screen.getByRole("button", { name }));
const corner = (name: string) => widget(name).querySelector("[data-stretch]");
/** Where the widgets stand: column, row, width and height in cells */
const places = () =>
  Object.fromEntries(
    Object.values(NAMES).map((name) => {
      const { gridColumn, gridRow } = widget(name).style;
      return [name, `${gridColumn}, ${gridRow}`.replaceAll(" / span ", "+")];
    }),
  );
const DEFAULT = { Waiting: "1+3, 1+3", Calendar: "4+3, 1+3", Splits: "1+3, 4+3", Budget: "4+3, 4+3" };

const startEditing = async () => {
  await click("Edit");
  // The corners appear with the library
  await waitFor(() => expect(corner("Waiting")).toBeInTheDocument());
};

// 1152 px of 6 columns: one column with its gap; one row with its gap
const COLUMN = (1152 + 16) / 6;
const ROW = 96;
const at = (columns: number, rows: number) => ({ clientX: 300 + columns * COLUMN, clientY: 300 + rows * ROW });

// Below `fireEvent`, not user-event: gestures are made of points on the page
const mouse = {
  press: (target: Element | null) => {
    if (!target) throw new Error("Nothing to press");
    fireEvent.mouseDown(target, at(0, 0));
  },
  moveBy: async (columns: number, rows: number) => {
    fireEvent.mouseMove(document, at(columns, rows));
    // The widgets follow the library's boxes from a MutationObserver
    await act(async () => {});
  },
  release: () => fireEvent.mouseUp(document),
};

const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", target: Element, columns = 0, rows = 0) => {
  const point = { identifier: 1, ...at(columns, rows) };
  const touches = type === "touchStart" || type === "touchMove" ? [point] : [];
  // False when the page is kept from scrolling (a move) or clicking (an end)
  return fireEvent[type](target, { touches, targetTouches: touches, changedTouches: [point] });
};
/** Holds the finger still, on a fake clock. Only around the holding: loading and user-event need the real one. */
const hold = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("StartView, dragging and stretching widgets", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1152);
    // jsdom does no layout; the library reads where a box stands from these two
    vi.spyOn(HTMLElement.prototype, "offsetParent", "get").mockImplementation(function (this: HTMLElement) {
      return this.parentElement;
    });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const [x, y] = this.style.transform.match(/-?[\d.]+(?=px)/g)?.map(Number) ?? [0, 0];
      return new DOMRect(x, y, parseFloat(this.style.width) || 0, parseFloat(this.style.height) || 0);
    });
    vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    document.documentElement.style.fontSize = "16px";
    vi.mocked(loadRemote).mockResolvedValue({ default: FakeWidget });
    account.save.mockReset().mockResolvedValue();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.documentElement.style.fontSize = "";
  });

  it("gives the freed place to a pushed widget and takes it back when the moved one goes on; the whole drag is one step", async () => {
    await openStart();
    await startEditing();
    expect(places()).toEqual(DEFAULT);

    mouse.press(screen.getByRole("heading", { name: "Waiting" }));
    await mouse.moveBy(3, 0);
    expect(places()).toEqual({ ...DEFAULT, Waiting: "4+3, 1+3", Calendar: "1+3, 1+3" });
    await mouse.moveBy(0, 6);
    expect(places()).toEqual({ ...DEFAULT, Waiting: "1+3, 7+3" });
    await mouse.moveBy(3, 3);
    expect(places()).toEqual({ ...DEFAULT, Waiting: "4+3, 4+3", Budget: "1+3, 1+3" });
    mouse.release();
    expect(places()).toEqual({ ...DEFAULT, Waiting: "4+3, 4+3", Budget: "1+3, 1+3" });

    await click("Undo");
    expect(places()).toEqual(DEFAULT);
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });

  it("lets a widget go at most two rows below the last one", async () => {
    await openStart();
    await startEditing();

    mouse.press(widget("Budget"));
    await mouse.moveBy(-3, 20);
    // The others end at row 6
    expect(places()).toEqual({ ...DEFAULT, Budget: "1+3, 9+3" });
  });

  it("changes the look while stretching, within the sizes of the widget, and keeps the widget running", async () => {
    await openStart();
    await user.click(screen.getAllByText("medium, 3 rows, 0 clicks")[0]);
    await startEditing();

    mouse.press(corner("Waiting"));
    await mouse.moveBy(-1, 1);
    expect(screen.getByText("small, 4 rows, 1 clicks")).toBeInTheDocument();
    await mouse.moveBy(3, 0);
    expect(screen.getByText("large, 3 rows, 1 clicks")).toBeInTheDocument();
    expect(places()).toMatchObject({ Waiting: "1+4, 1+3", Calendar: "4+3, 4+3" });
    mouse.release();
    await click("Done");

    await waitFor(() => expect(account.save).toHaveBeenCalledOnce());
    expect(account.save.mock.calls[0][0].widgets[0]).toEqual({
      id: "waiting",
      phone: { x: 0, y: 0, w: 2, h: 3 },
      desktop: { x: 0, y: 0, w: 4, h: 3 },
    });
  });

  it("stretches a widget at the right edge from its left corner", async () => {
    await openStart();
    await startEditing();

    mouse.press(corner("Calendar"));
    await mouse.moveBy(1, 0);
    expect(places()).toMatchObject({ Calendar: "5+2, 1+3" });
    await mouse.moveBy(-1, 0);
    expect(places()).toMatchObject({ Calendar: "3+4, 1+3", Waiting: "1+3, 4+3" });
  });

  it("stretches a widget from its other corner once it has been moved away from the edge", async () => {
    await openStart();
    await startEditing();
    mouse.press(widget("Calendar"));
    await mouse.moveBy(-3, 6);
    mouse.release();

    mouse.press(corner("Calendar"));
    await mouse.moveBy(1, 0);
    mouse.release();
    expect(places()).toEqual({ ...DEFAULT, Calendar: "1+4, 7+3" });
  });

  it("ignores the keys while a widget is dragged", async () => {
    await openStart();
    await startEditing();
    mouse.press(widget("Waiting"));
    await mouse.moveBy(3, 0);
    act(() => widget("Waiting").focus());
    await user.keyboard("{Delete}");
    mouse.release();
    expect(places()).toEqual({ ...DEFAULT, Waiting: "4+3, 1+3", Calendar: "1+3, 1+3" });
  });

  it("shows the cells of the grid with one empty row below the last widget", async () => {
    await openStart();
    expect(document.querySelectorAll("[data-cell]")).toHaveLength(0);
    await startEditing();
    expect(document.querySelectorAll("[data-cell]")).toHaveLength(7 * 6);
  });

  it("does not start a step for a click, nor drag anything outside edit mode", async () => {
    await openStart();
    mouse.press(widget("Waiting"));
    await mouse.moveBy(3, 0);
    mouse.release();
    expect(places()).toEqual(DEFAULT);

    await startEditing();
    mouse.press(widget("Waiting"));
    mouse.release();
    await mouse.moveBy(3, 0);
    expect(places()).toEqual(DEFAULT);
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });

  it("opens edit mode when a widget is held with a finger and moves it in the same touch", async () => {
    await openStart();
    const content = screen.getAllByText("medium, 3 rows, 0 clicks")[0];
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    touch("touchStart", content);
    expect(touch("touchMove", content, 0, 0.05)).toBe(true);
    await hold(250);
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    await hold(100);
    expect(screen.getByRole("region", { name: "Editing the dashboard" })).toBeInTheDocument();
    vi.useRealTimers();
    await waitFor(() => expect(corner("Waiting")).toBeInTheDocument());

    expect(touch("touchMove", content, 3, 0)).toBe(false);
    expect(places()).toMatchObject({ Waiting: "4+3, 1+3", Calendar: "1+3, 1+3" });
    expect(touch("touchEnd", content, 3, 0)).toBe(false);
    expect(places()).toMatchObject({ Waiting: "4+3, 1+3", Calendar: "1+3, 1+3" });

    await click("Undo");
    expect(places()).toEqual(DEFAULT);
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });

  it("only opens edit mode when the held widget is let go before it could move", async () => {
    await openStart();
    const content = screen.getAllByText("medium, 3 rows, 0 clicks")[0];
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    touch("touchStart", content);
    // Not awaited, so that the finger is lifted before the library has loaded
    act(() => void vi.advanceTimersByTime(300));
    expect(screen.getByRole("region", { name: "Editing the dashboard" })).toBeInTheDocument();
    expect(corner("Waiting")).toBeNull();
    touch("touchEnd", content);
    vi.useRealTimers();
    await waitFor(() => expect(corner("Waiting")).toBeInTheDocument());

    await mouse.moveBy(3, 0);
    expect(places()).toEqual(DEFAULT);
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });

  it("does not take zooming with two fingers for holding", async () => {
    await openStart();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    touch("touchStart", widget("Waiting"));
    // The second one lands beside the widgets
    const points = [1, 2].map((identifier) => ({ identifier, ...at(0, 0) }));
    fireEvent.touchStart(screen.getByRole("heading", { level: 1 }), { touches: points, changedTouches: points.slice(1) });
    await hold(350);
    expect(screen.queryByRole("region", { name: "Editing the dashboard" })).not.toBeInTheDocument();
  });

  it("leaves a swipe to the page, also in edit mode", async () => {
    await openStart();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    touch("touchStart", widget("Waiting"));
    expect(touch("touchMove", widget("Waiting"), 0, -0.2)).toBe(true);
    await hold(350);
    expect(screen.queryByRole("region", { name: "Editing the dashboard" })).not.toBeInTheDocument();
    vi.useRealTimers();

    await startEditing();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    touch("touchStart", widget("Waiting"));
    expect(touch("touchMove", widget("Waiting"), 0, -0.2)).toBe(true);
    await hold(350);
    expect(touch("touchMove", widget("Waiting"), 0, 3)).toBe(true);
    expect(places()).toEqual(DEFAULT);
  });

  it("stretches at once with a finger, and puts everything back when the system takes the touch away", async () => {
    await openStart();
    await startEditing();
    const handle = corner("Waiting");
    if (!handle) throw new Error("No corner");
    touch("touchStart", handle);
    expect(touch("touchMove", handle, 1, 0)).toBe(false);
    expect(places()).toMatchObject({ Waiting: "1+4, 1+3", Calendar: "4+3, 4+3" });

    touch("touchCancel", handle);
    expect(places()).toEqual(DEFAULT);
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });
});
