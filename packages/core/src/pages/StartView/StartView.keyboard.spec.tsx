import { loadRemote } from "@module-federation/runtime";
import type { WidgetProps } from "@flaner/shared/types";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as DashboardsApi from "../../api/dashboards";
import type { DashboardArrangement } from "../../api/dashboards";
import en from "../../../public/locales/en/common.json";
import pl from "../../../public/locales/pl/common.json";
// Loaded once before the tests: the first import compiles all of Start, which on a slow CI runner takes longer than a
// test may. The tests import it again after `vi.resetModules()`, already compiled.
import "@flaner/test-utils";
import "@flaner/ui-components";
import "./StartView";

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

const FakeWidget = ({ size, rows }: WidgetProps) => <p>{`${size}, ${rows} rows`}</p>;

/** jsdom does no layout: the dashboard is as wide as the test says */
let dashboardWidth = 1152;
const observers = new Set<() => void>();
/** Narrows or widens the dashboard under an open page */
const changeWidth = (width: number) =>
  act(() => {
    dashboardWidth = width;
    observers.forEach((notify) => notify());
  });

/** The widgets of the default dashboard under short names, whatever the real catalogue holds */
const NAMES: Record<string, string> = { waiting: "Waiting", calendar: "Calendar", splits: "Splits", "budget-summary": "Budget" };

const openStart = async (lng = "en") => {
  vi.resetModules();
  vi.doMock("../../widgetRegistry", async () => {
    const actual = await vi.importActual<typeof import("../../widgetRegistry")>("../../widgetRegistry");
    const [calendar] = actual.WIDGETS.filter(({ id }) => id === "calendar");
    const widgets = Object.entries(NAMES).map(([id, nameKey]) => actual.createWidgetEntry({ ...calendar, id, nameKey }));
    return { ...actual, WIDGETS: widgets, findWidget: (id: string) => widgets.find((widget) => widget.id === id) };
  });
  const { createMockUser, createTestI18n, renderWithProviders } = await import("@flaner/test-utils");
  const { Toaster } = await import("@flaner/ui-components");
  const { StartView } = await import("./StartView");
  const i18nInstance = createTestI18n({ en: { common: en }, pl: { common: pl } });
  void i18nInstance.changeLanguage(lng);
  const ui = (
    <>
      <StartView />
      <Toaster />
    </>
  );
  renderWithProviders(ui, { i18nInstance, user: createMockUser() });
  await screen.findByRole("region", { name: "Calendar" });
};

const user = userEvent.setup();
const widget = (name: string) => screen.getByRole("region", { name });
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => user.click(button(name));
/** Where the widgets stand: column, row, width and height in cells */
const places = () =>
  Object.fromEntries(
    Object.values(NAMES).map((name) => {
      const { gridColumn, gridRow } = widget(name).style;
      return [name, `${gridColumn}, ${gridRow}`.replaceAll(" / span ", "+")];
    }),
  );
const DEFAULT = { Waiting: "1+3, 1+3", Calendar: "4+3, 1+3", Splits: "1+3, 4+3", Budget: "4+3, 4+3" };
const PHONE_DEFAULT = { Waiting: "1+2, 1+3", Calendar: "1+1, 4+2", Splits: "2+1, 4+2", Budget: "1+2, 6+3" };

/** What a screen reader was told last */
const announced = () => document.querySelector("[aria-live=assertive]")?.parentElement?.textContent;

/** The widget itself or a button of its own */
const hasFocus = (name: string) => widget(name).contains(document.activeElement);

/** Goes to a widget with Tab, as a keyboard user does */
const tabTo = async (name: string) => {
  for (let presses = 0; presses < 30 && document.activeElement !== widget(name); presses++) await user.tab();
  expect(widget(name)).toHaveFocus();
};
const startEditing = async () => {
  await click("Edit");
  // The corners appear with the library
  await waitFor(() => expect(widget("Waiting").querySelector("[data-stretch]")).toBeInTheDocument());
};
const chooseMoveWithArrows = async (name: string) => {
  await click(`Options of the widget ${name}`);
  await user.click(await screen.findByRole("menuitem", { name: "Move with arrows" }));
  return screen.findByRole("application", { name: `Moving the widget ${name}` });
};

describe("StartView, moving and resizing widgets without dragging", () => {
  beforeEach(() => {
    dashboardWidth = 1152;
    observers.clear();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        notify: () => void;
        constructor(notify: () => void) {
          this.notify = notify;
        }
        observe() {
          observers.add(this.notify);
        }
        disconnect() {
          observers.delete(this.notify);
        }
      },
    );
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => dashboardWidth);
    HTMLElement.prototype.scrollIntoView = vi.fn();
    document.documentElement.style.fontSize = "16px";
    vi.mocked(loadRemote).mockResolvedValue({ default: FakeWidget });
    account.save.mockReset().mockResolvedValue();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.documentElement.style.fontSize = "";
  });

  it("picks up with Enter, moves with the arrows and drops with Enter as one step, saved with Done", async () => {
    await openStart();
    await startEditing();
    await tabTo("Waiting");
    await user.keyboard("{Enter}");
    expect(widget("Waiting")).toContainElement(screen.getByRole("application"));

    await user.keyboard("{ArrowRight}");
    expect(places()).toEqual({ ...DEFAULT, Waiting: "2+3, 1+3", Calendar: "4+3, 4+3", Budget: "4+3, 7+3" });
    // On top of the Calendar now, which takes the freed place, as in a drag
    await user.keyboard("{ArrowRight}{ArrowRight}");
    const swapped = { ...DEFAULT, Waiting: "4+3, 1+3", Calendar: "1+3, 1+3" };
    expect(places()).toEqual(swapped);
    expect(hasFocus("Waiting")).toBe(true);

    await user.keyboard("{Enter}");
    expect(screen.queryByRole("application")).not.toBeInTheDocument();
    expect(widget("Waiting")).toHaveFocus();
    expect(places()).toEqual(swapped);
    await user.keyboard("{ArrowDown}");
    expect(places()).toEqual(swapped);

    await click("Undo");
    expect(places()).toEqual(DEFAULT);
    expect(button("Undo")).toBeDisabled();

    await tabTo("Waiting");
    await user.keyboard("{Enter}{ArrowRight}{ArrowRight}{ArrowRight}{Enter}");
    await click("Done");
    await waitFor(() => expect(account.save).toHaveBeenCalledOnce());
    expect(account.save.mock.calls[0][0].widgets[0]).toEqual({
      id: "waiting",
      phone: { x: 0, y: 0, w: 2, h: 3 },
      desktop: { x: 3, y: 0, w: 3, h: 3 },
    });
  });

  it("resizes with Shift and the arrows, and the look changes on the way", async () => {
    await openStart();
    await startEditing();
    await tabTo("Waiting");
    await user.keyboard("{Enter}{Shift>}{ArrowRight}{ArrowDown}{/Shift}");
    expect(places()).toMatchObject({ Waiting: "1+4, 1+4", Splits: "1+3, 5+3", Calendar: "4+3, 5+3" });
    expect(screen.getByText("large, 4 rows")).toBeInTheDocument();

    await user.keyboard("{Shift>}{ArrowLeft}{ArrowUp}{/Shift}");
    expect(places()).toEqual(DEFAULT);
    await user.keyboard("{Enter}");
    expect(button("Undo")).toBeDisabled();
  });

  it("puts everything back with Escape", async () => {
    await openStart();
    await startEditing();
    await tabTo("Splits");
    await user.keyboard("{Enter}{ArrowUp}{ArrowUp}{ArrowUp}");
    expect(places()).not.toEqual(DEFAULT);

    await user.keyboard("{Escape}");
    expect(places()).toEqual(DEFAULT);
    expect(widget("Splits")).toHaveFocus();
    expect(announced()).toBe("Splits is back in its place: column 1, row 4");
    expect(button("Undo")).toBeDisabled();
  });

  it("removes with Delete and moves the focus to the next widget, then to the previous one, then to the bar", async () => {
    await openStart();
    await startEditing();
    await tabTo("Calendar");
    await user.keyboard("{Delete}");
    expect(screen.queryByRole("region", { name: "Calendar" })).not.toBeInTheDocument();
    expect(widget("Splits")).toHaveFocus();

    await tabTo("Budget");
    // Also while it is carried
    await user.keyboard("{Enter}{ArrowUp}{Delete}");
    expect(widget("Splits")).toHaveFocus();
    await user.keyboard("{Delete}");
    expect(widget("Waiting")).toHaveFocus();
    await user.keyboard("{Delete}");
    expect(screen.getByRole("region", { name: "Editing the dashboard" })).toHaveFocus();
  });

  it("no longer offers to undo a removal once another widget is picked up", async () => {
    await openStart();
    await startEditing();
    await tabTo("Calendar");
    await user.keyboard("{Delete}");
    expect(await screen.findByText("Removed: Calendar")).toBeInTheDocument();
    // Its "Undo" would take back the move instead
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.queryByText("Removed: Calendar")).not.toBeInTheDocument());
    await user.keyboard("{Escape}");
    await click("Undo");
    expect(places()).toEqual(DEFAULT);
  });

  it("scrolls back to the widget when moving it is cancelled", async () => {
    await openStart();
    await startEditing();
    await tabTo("Waiting");
    await user.keyboard("{Enter}{ArrowDown}{ArrowDown}");
    const scroll = vi.fn();
    HTMLElement.prototype.scrollIntoView = function () {
      scroll([...document.querySelectorAll("[data-cell]")].indexOf(this));
    };
    await user.keyboard("{Escape}");
    // Its top left cell
    expect(scroll).toHaveBeenLastCalledWith(0);
  });

  it("moves the focus to the next widget after removing one from its menu", async () => {
    await openStart();
    await startEditing();
    await click("Options of the widget Waiting");
    await user.click(await screen.findByRole("menuitem", { name: "Remove from dashboard" }));
    await waitFor(() => expect(widget("Calendar")).toHaveFocus());
  });

  it("moves with the arrow buttons opened from the menu, on the desktop", async () => {
    await openStart();
    await startEditing();
    const pad = await chooseMoveWithArrows("Calendar");
    await waitFor(() => expect(within(pad).getByRole("button", { name: "Drop here" })).toHaveFocus());
    expect(within(pad).getByRole("button", { name: "Right" })).toHaveAttribute("aria-disabled", "true");

    await click("Left");
    await click("Left");
    await click("Left");
    expect(places()).toEqual({ ...DEFAULT, Waiting: "4+3, 1+3", Calendar: "1+3, 1+3" });
    // The keys work from the buttons too
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(places()).toEqual(DEFAULT);
    await click("Down");
    await click("Drop here");
    expect(places()).toMatchObject({ Calendar: "4+3, 2+3", Budget: "4+3, 5+3" });
    expect(widget("Calendar")).toHaveFocus();

    await chooseMoveWithArrows("Calendar");
    await click("Up");
    await click("Cancel moving");
    expect(places()).toMatchObject({ Calendar: "4+3, 2+3" });
    expect(widget("Calendar")).toHaveFocus();
  });

  it("moves with the arrow buttons on the phone grid", async () => {
    dashboardWidth = 343;
    await openStart();
    await startEditing();
    await chooseMoveWithArrows("Splits");
    await click("Left");
    expect(places()).toEqual({ ...PHONE_DEFAULT, Splits: "1+1, 4+2", Calendar: "2+1, 4+2" });
    await click("Drop here");
    await click("Done");
    await waitFor(() => expect(account.save).toHaveBeenCalledOnce());
    const [{ widgets }] = account.save.mock.calls[0];
    expect(widgets.find(({ id }) => id === "splits")).toEqual({
      id: "splits",
      phone: { x: 0, y: 3, w: 1, h: 2 },
      desktop: { x: 0, y: 3, w: 3, h: 3 },
    });
  });

  it("drops the widget where it stands when the user goes on to something else", async () => {
    await openStart();
    await startEditing();
    await chooseMoveWithArrows("Budget");
    await click("Down");
    await click("Done");
    await waitFor(() => expect(account.save).toHaveBeenCalledOnce());
    expect(account.save.mock.calls[0][0].widgets[3].desktop).toEqual({ x: 3, y: 4, w: 3, h: 3 });

    await startEditing();
    await tabTo("Budget");
    await user.keyboard("{Enter}{ArrowDown}");
    // Past the last button of the pad
    await user.tab({ shift: true });
    for (let presses = 0; presses < 10 && screen.queryByRole("application"); presses++) await user.tab();
    expect(screen.queryByRole("application")).not.toBeInTheDocument();
    expect(hasFocus("Budget")).toBe(false);
    expect(places()).toMatchObject({ Budget: "4+3, 6+3" });
  });

  it("lets go of the widget when the window changes to the other grid", async () => {
    await openStart();
    await startEditing();
    await chooseMoveWithArrows("Waiting");
    await click("Down");
    await changeWidth(343);
    expect(screen.queryByRole("application")).not.toBeInTheDocument();
    expect(places()).toEqual(PHONE_DEFAULT);
    expect(widget("Waiting")).toHaveFocus();
    expect(announced()).toBe("Waiting is back in its place: column 1, row 1");
    await changeWidth(1152);
    expect(screen.queryByRole("application")).not.toBeInTheDocument();
    expect(places()).toEqual(DEFAULT);
  });

  it("does nothing with the keys outside edit mode, nor from the ⋮ menu", async () => {
    await openStart();
    expect(widget("Waiting")).not.toHaveAttribute("tabindex");

    await startEditing();
    button("Options of the widget Waiting").focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("menu");
    await user.keyboard("{ArrowDown}{Delete}{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(screen.queryByRole("application")).not.toBeInTheDocument();
    expect(places()).toEqual(DEFAULT);
  });

  it("announces every step with the widget's name", async () => {
    await openStart();
    await startEditing();
    await tabTo("Waiting");
    expect(widget("Waiting")).toHaveAccessibleDescription(/^Enter picks the widget up/);

    await user.keyboard("{Enter}");
    expect(announced()).toMatch(/^Waiting picked up: column 1, row 1\. Arrows move it/);
    await user.keyboard("{ArrowRight}");
    expect(announced()).toBe("Waiting: column 2, row 1");
    await user.keyboard("{ArrowUp}");
    expect(announced()).toBe("Waiting cannot go any further");
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(announced()).toBe("Waiting: Large, height 3, column 2");
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(announced()).toBe("Waiting cannot be any larger or smaller this way");
    await user.keyboard("{Enter}");
    expect(announced()).toBe("Waiting dropped: column 2, row 1");
    await click("Undo");
    expect(announced()).toBe("Last step undone");

    await click("Options of the widget Budget");
    await user.click(await screen.findByRole("menuitemradio", { name: "Small" }));
    expect(announced()).toBe("Budget: Small, height 3, column 4");
  });

  it("repeats an announcement that has not changed, so that it is read again", async () => {
    await openStart();
    await startEditing();
    await tabTo("Waiting");
    await user.keyboard("{Enter}{ArrowUp}");
    const said = screen.getByText("Waiting cannot go any further");
    await user.keyboard("{ArrowUp}");
    expect(screen.getByText("Waiting cannot go any further")).not.toBe(said);
  });

  it("speaks Polish", async () => {
    await openStart("pl");
    await click("Edytuj");
    await click("Opcje widżetu Splits");
    await user.click(await screen.findByRole("menuitem", { name: "Przenieś strzałkami" }));
    await screen.findByRole("application", { name: "Przenoszenie widżetu Splits" });
    await click("W prawo");
    expect(announced()).toBe("Splits: kolumna 2, wiersz 4");
    await click("Upuść tutaj");
    expect(announced()).toBe("Splits, upuszczono: kolumna 2, wiersz 4");
  });
});
