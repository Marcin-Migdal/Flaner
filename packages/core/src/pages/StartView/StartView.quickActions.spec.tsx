import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { loadRemote } from "@module-federation/runtime";
import { MFE_NAMES } from "@flaner/shared/constants";
import { Zap } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as DashboardsApi from "../../api/dashboards";
import type { DashboardArrangement, DashboardDoc } from "../../api/dashboards";
import en from "../../../public/locales/en/common.json";
import pl from "../../../public/locales/pl/common.json";
// Loaded once before the tests: the first import compiles all of Start, which on a slow CI runner takes longer than a
// test may. The tests import it again after `vi.resetModules()`, already compiled.
import "@flaner/test-utils";
import "@flaner/ui-components";
import "./StartView";

vi.mock("@module-federation/runtime", () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }));

/** The account's saved dashboard: what one visit saves, the next one reads */
const account = vi.hoisted(() => ({
  read: vi.fn<() => Promise<DashboardDoc>>(),
  save: vi.fn<(arrangement: DashboardArrangement) => Promise<void>>(),
}));
vi.mock("../../api/dashboards", (): typeof DashboardsApi => ({
  getDashboard: () => account.read(),
  getDashboardFromDevice: () => Promise.reject(new Error("Not on this device")),
  subscribeToDashboard: () => () => {},
  saveDashboardArrangement: (_uid, arrangement) => account.save(arrangement),
  dismissWidgets: () => Promise.resolve(),
}));

class FakeResizeObserver implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/** The whole catalogue in these tests: the real one grows with every new action */
const ACTIONS = ["Action A", "Action B", "Action C", "Action D"];
/** One of this version's withdrawn actions, and one from a newer version */
const [WITHDRAWN, UNKNOWN] = ["withdrawn", "from-the-future"];

const openStart = async (quickActions: string[], lng = "en") => {
  let saved: DashboardDoc = { arrangement: { widgets: [], quickActions } };
  account.read.mockImplementation(() => Promise.resolve(saved));
  account.save.mockImplementation((arrangement) => {
    saved = { ...saved, arrangement };
    return Promise.resolve();
  });
  return visitStart(lng);
};

const visitStart = async (lng = "en") => {
  vi.resetModules();
  const { createMockUser, createTestI18n, renderWithProviders } = await import("@flaner/test-utils");
  const { QUICK_ACTIONS, WITHDRAWN_QUICK_ACTIONS } = await import("../../quickActionRegistry");
  const { StartView } = await import("./StartView");
  const fakes = ACTIONS.map((id) => ({ id, labelKey: `extra.${id}`, Icon: Zap, app: MFE_NAMES.TOOLS, path: `/${id}` }));
  QUICK_ACTIONS.splice(0, QUICK_ACTIONS.length, ...fakes);
  WITHDRAWN_QUICK_ACTIONS.push(WITHDRAWN);
  const extra = Object.fromEntries(ACTIONS.map((id) => [id, id]));
  const i18n = createTestI18n({ en: { common: { ...en, extra } }, pl: { common: { ...pl, extra } } });
  void i18n.changeLanguage(lng);
  return renderWithProviders(<StartView />, { i18nInstance: i18n, user: createMockUser() });
};

const user = userEvent.setup();
const button = (name: string) => screen.getByRole("button", { name });
const strip = () => screen.getByRole("group", { name: "Quick actions" });
/** The actions of the strip in edit mode, in order */
const listed = () =>
  within(strip())
    .queryAllByRole("listitem")
    .map(({ textContent }) => textContent);
const startEditing = async () => {
  await waitFor(() => expect(button("Edit")).toBeEnabled());
  await user.click(button("Edit"));
};
const saveAndGetActions = async () => {
  await user.click(button("Done"));
  await waitFor(() => expect(account.save).toHaveBeenCalledOnce());
  return account.save.mock.calls[0][0].quickActions;
};

describe("StartView, choosing the quick actions", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1152);
    document.documentElement.style.fontSize = "16px";
    // Missing in jsdom
    HTMLElement.prototype.setPointerCapture = () => {};
    vi.mocked(loadRemote).mockResolvedValue({ default: () => null });
    account.read.mockReset();
    account.save.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.documentElement.style.fontSize = "";
  });

  it("removes an action, moves the focus to the next one, and shows the rest after Done and on the next visit", async () => {
    const { unmount } = await openStart(["Action A", "Action B", "Action C"]);
    await startEditing();
    expect(listed()).toEqual(["Action A", "Action B", "Action C"]);
    // Nothing starts an action while editing
    expect(within(strip()).queryByRole("link")).not.toBeInTheDocument();

    await user.click(button("Remove: Action B"));
    expect(listed()).toEqual(["Action A", "Action C"]);
    expect(button("Remove: Action C")).toHaveFocus();
    await user.click(button("Remove: Action C"));
    expect(button("Remove: Action A")).toHaveFocus();

    expect(await saveAndGetActions()).toEqual(["Action A"]);
    expect(within(strip()).getByRole("link", { name: "Action A" })).toBeInTheDocument();
    unmount();
    await visitStart();
    expect(await screen.findByRole("link", { name: "Action A" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Action B" })).not.toBeInTheDocument();
  });

  it("says that it is empty while editing, and is hidden otherwise", async () => {
    await openStart(["Action A"]);
    await startEditing();
    expect(within(strip()).queryByText(/No quick actions/)).not.toBeInTheDocument();
    await user.click(button("Remove: Action A"));

    expect(within(strip()).getByText("No quick actions. Outside editing the strip is hidden.")).toBeInTheDocument();
    expect(button("Add a quick action")).toHaveFocus();
    expect(await saveAndGetActions()).toEqual([]);
    expect(screen.queryByRole("group", { name: "Quick actions" })).not.toBeInTheDocument();
  });

  it("adds an action at the end from the list of the missing ones, and moves the focus to it", async () => {
    await openStart(["Action C", "Action A"]);
    await startEditing();
    await user.click(button("Add a quick action"));
    const list = await screen.findByRole("dialog", { name: "Add a quick action" });
    expect(within(list).getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual(["Action B", "Action D"]);

    await user.click(within(list).getByRole("button", { name: "Action D" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(listed()).toEqual(["Action C", "Action A", "Action D"]);
    await waitFor(() => expect(button("Change the position of: Action D")).toHaveFocus());
    expect(await saveAndGetActions()).toEqual(["Action C", "Action A", "Action D"]);
  });

  it("says that every action is added, and gives the focus back when the list is closed", async () => {
    await openStart(ACTIONS);
    await startEditing();
    await user.click(button("Add a quick action"));
    const list = await screen.findByRole("dialog", { name: "Add a quick action" });
    expect(within(list).getByText("All quick actions are already added")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(button("Add a quick action")).toHaveFocus());
    expect(button("Undo")).toBeDisabled();
  });

  it("moves an action with the keyboard, step by step, and announces its position", async () => {
    await openStart(["Action A", "Action B", "Action C"]);
    await startEditing();
    act(() => button("Change the position of: Action A").focus());
    await user.keyboard("{Enter}");
    // The first one cannot go earlier
    expect(await screen.findByRole("menuitem", { name: "Move earlier" })).toHaveAttribute("aria-disabled", "true");
    const later = screen.getByRole("menuitem", { name: "Move later" });
    await waitFor(() => expect(later).toHaveFocus());

    await user.keyboard("{Enter}");
    // Not hidden from a screen reader by the open menu
    const announcement = screen.getByText("Action A: position 2 of 3");
    expect(announcement.closest("[aria-live=polite]")).toBeInTheDocument();
    expect(announcement.closest("[aria-hidden=true]")).toBeNull();
    await user.keyboard("{Enter}");
    expect(screen.getByText("Action A: position 3 of 3")).toBeInTheDocument();
    expect(later).toHaveAttribute("aria-disabled", "true");

    await user.keyboard("{Escape}");
    await waitFor(() => expect(button("Change the position of: Action A")).toHaveFocus());
    expect(listed()).toEqual(["Action B", "Action C", "Action A"]);
    expect(await saveAndGetActions()).toEqual(["Action B", "Action C", "Action A"]);
  });

  it("moves an action with clicks alone", async () => {
    await openStart(["Action A", "Action B"]);
    await startEditing();
    await user.click(button("Change the position of: Action B"));
    await user.click(await screen.findByRole("menuitem", { name: "Move earlier" }));
    await user.keyboard("{Escape}");
    expect(listed()).toEqual(["Action B", "Action A"]);
  });

  describe("dragging by the handle", () => {
    /** jsdom does no layout: one row of actions, each 100 px wide */
    const layOut = () =>
      within(strip())
        .getAllByRole("listitem")
        .forEach((item, index) => {
          item.getBoundingClientRect = () => new DOMRect(index * 100, 0, 100, 40);
        });
    const handleOf = (name: string) => button(`Change the position of: ${name}`);
    const drag = (handle: HTMLElement, ...points: number[]) => {
      fireEvent.pointerDown(handle, { button: 0, clientX: points[0], clientY: 20, pointerId: 1 });
      for (const clientX of points.slice(1)) fireEvent.pointerMove(handle, { clientX, clientY: 20, pointerId: 1 });
    };
    const drop = (handle: HTMLElement) => {
      fireEvent.pointerUp(handle, { pointerId: 1 });
      fireEvent.click(handle, { detail: 1 });
    };

    it("drops the action where the pointer is, as one step, without opening the menu", async () => {
      await openStart(["Action A", "Action B", "Action C"]);
      await startEditing();
      layOut();
      const handle = handleOf("Action A");
      drag(handle, 10, 60, 150, 250);
      drop(handle);

      expect(listed()).toEqual(["Action B", "Action C", "Action A"]);
      expect(screen.getByText("Action A: position 3 of 3")).toBeInTheDocument();
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
      await user.click(button("Undo"));
      expect(listed()).toEqual(["Action A", "Action B", "Action C"]);
      expect(button("Undo")).toBeDisabled();
    });

    it("follows a move that comes together with the release", async () => {
      await openStart(["Action A", "Action B", "Action C"]);
      await startEditing();
      layOut();
      const handle = handleOf("Action A");
      // Nothing is rendered in between, as after a quick flick
      act(() => {
        drag(handle, 10, 150, 250);
        fireEvent.pointerUp(handle, { pointerId: 1 });
      });
      expect(listed()).toEqual(["Action B", "Action C", "Action A"]);
    });

    it("is not taken over by a second finger, and ends when the list changes under it", async () => {
      await openStart(["Action A", "Action B", "Action C"]);
      await startEditing();
      layOut();
      const handle = handleOf("Action A");
      drag(handle, 10, 150);
      fireEvent.pointerDown(handleOf("Action C"), { button: 0, clientX: 210, clientY: 20, pointerId: 2 });
      fireEvent.pointerMove(handleOf("Action C"), { clientX: 10, clientY: 20, pointerId: 2 });
      fireEvent.pointerUp(handleOf("Action C"), { pointerId: 2 });
      expect(listed()).toEqual(["Action A", "Action B", "Action C"]);

      fireEvent.click(button("Remove: Action B"));
      drop(handle);
      expect(listed()).toEqual(["Action A", "Action C"]);
      // A click without a pointer (voice control) still opens the menu
      fireEvent.click(handle);
      expect(await screen.findByRole("menu")).toBeInTheDocument();
    });

    it("changes nothing after Escape", async () => {
      await openStart(["Action A", "Action B"]);
      await startEditing();
      layOut();
      const handle = handleOf("Action A");
      drag(handle, 10, 60, 150);
      await user.keyboard("{Escape}");
      drop(handle);

      expect(listed()).toEqual(["Action A", "Action B"]);
      expect(button("Undo")).toBeDisabled();
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
  });

  it("covers the quick actions with Undo, Cancel and Restore default", async () => {
    await openStart(["Action A", "Action B"]);
    await startEditing();
    await user.click(button("Remove: Action A"));
    await user.click(button("Undo"));
    expect(listed()).toEqual(["Action A", "Action B"]);

    await user.click(button("Remove: Action A"));
    await user.click(button("Cancel"));
    expect(within(strip()).getAllByRole("link").map(({ textContent }) => textContent)).toEqual(["Action A", "Action B"]);
    expect(account.save).not.toHaveBeenCalled();

    await startEditing();
    await user.click(button("Restore default"));
    // The default's own actions are not in this catalogue
    expect(listed()).toEqual([]);
    expect(await saveAndGetActions()).toEqual(["addExpense", "addEvent", "addTransaction"]);
  });

  it("hides an unknown and a withdrawn action; Done keeps the first in its place and drops the second", async () => {
    await openStart(["Action A", UNKNOWN, WITHDRAWN, "Action B"]);
    await startEditing();
    expect(listed()).toEqual(["Action A", "Action B"]);
    await user.click(button("Change the position of: Action A"));
    await user.click(await screen.findByRole("menuitem", { name: "Move later" }));
    expect(screen.getByText("Action A: position 2 of 2")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    expect(await saveAndGetActions()).toEqual(["Action B", UNKNOWN, "Action A"]);
  });

  it("says that it is empty when only unknown actions are left", async () => {
    await openStart([UNKNOWN]);
    await startEditing();
    expect(within(strip()).getByText(/^No quick actions/)).toBeInTheDocument();
  });

  it("speaks Polish", async () => {
    await openStart(["Action A"], "pl");
    await waitFor(() => expect(button("Edytuj")).toBeEnabled());
    await user.click(button("Edytuj"));
    await user.click(button("Usuń: Action A"));
    expect(screen.getByText("Brak szybkich akcji. Poza edycją paska nie widać.")).toBeInTheDocument();
    await user.click(button("Dodaj szybką akcję"));
    expect(await screen.findByRole("dialog", { name: "Dodaj szybką akcję" })).toBeInTheDocument();
  });
});
