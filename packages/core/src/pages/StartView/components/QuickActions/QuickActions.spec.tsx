import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { loadRemote } from "@module-federation/runtime";
import type { QuickActionCheckProps, QuickActionFormProps } from "@flaner/shared/types";
import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import { useEffect } from "react";
import { useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../../public/locales/en/common.json";
import pl from "../../../../../public/locales/pl/common.json";
import { QuickActions } from "./QuickActions";

vi.mock("@module-federation/runtime", () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }));

const IDS = ["addEvent", "addTransaction"];

/** jsdom does no layout: every button is 100 px wide, the row as wide as the test says */
let rowWidth = 1000;
const observers = new Set<() => void>();
class FakeResizeObserver implements ResizeObserver {
  private readonly notify: () => void;
  constructor(callback: ResizeObserverCallback) {
    this.notify = () => callback([], this);
  }
  observe() {
    observers.add(this.notify);
  }
  unobserve() {}
  disconnect() {
    observers.delete(this.notify);
  }
}
const resizeTo = (width: number) =>
  act(() => {
    rowWidth = width;
    observers.forEach((notify) => notify());
  });

/** The app's form in place of the remote's */
const FakeForm = ({ open, onOpenChange }: QuickActionFormProps) =>
  open ? (
    <div role="dialog" aria-label="Event form">
      <button type="button" onClick={() => onOpenChange?.(false)}>
        Save
      </button>
    </div>
  ) : null;

/** The app's check in place of the remote's: says at once why the actions cannot be used */
const serveCheck = (reason: string | undefined) => {
  const Check = ({ onReasonChange }: QuickActionCheckProps) => {
    useEffect(() => onReasonChange?.(reason), [onReasonChange]);
    return null;
  };
  vi.mocked(loadRemote).mockImplementation((id) =>
    Promise.resolve({ default: id === "planning/SplitGroupCheck" ? Check : FakeForm }),
  );
};

const Address = () => {
  const { pathname, search } = useLocation();
  return <output aria-label="address">{pathname + search}</output>;
};

const renderStrip = ({ ids = IDS, isLoading = false, lng = "en" } = {}) => {
  const i18n = createTestI18n({ en: { common: en }, pl: { common: pl } });
  void i18n.changeLanguage(lng);
  return renderWithProviders(
    <>
      <QuickActions ids={ids} isLoading={isLoading} />
      <Address />
    </>,
    { i18nInstance: i18n },
  );
};

const strip = () => screen.getByRole("group", { name: "Quick actions" });
/** Buttons and links in their order; the ones that do not fit are hidden, not removed */
const shown = () =>
  within(strip())
    .getAllByText(/./, { ignore: "[aria-hidden=true]" })
    .map((element) => element.textContent);

describe("QuickActions", () => {
  beforeEach(() => {
    rowWidth = 1000;
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      // An element taken out of the page has no size
      if (!this.isConnected) return new DOMRect();
      return new DOMRect(0, 0, this.matches("[data-slot=quick-actions-row]") ? rowWidth : 100, 36);
    });
    vi.mocked(loadRemote).mockReset().mockResolvedValue({ default: FakeForm });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows the given actions in the given order, without the unknown ones", () => {
    renderStrip({ ids: ["addTransaction", "fromTheFuture", "addEvent"] });

    expect(shown()).toEqual(["Add a transaction", "Add an event"]);
    expect(loadRemote).not.toHaveBeenCalled();
  });

  it("is in Polish too", () => {
    renderStrip({ lng: "pl" });
    expect(screen.getByRole("button", { name: "Dodaj wydarzenie" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dodaj transakcję" })).toBeInTheDocument();
  });

  it.each([{ ids: [] }, { ids: ["fromTheFuture"] }])("is hidden when it has nothing to show ($ids)", ({ ids }) => {
    renderStrip({ ids });
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("shows only a skeleton while the saved dashboard loads", () => {
    const { container } = renderStrip({ isLoading: true });
    expect(container.querySelector("[data-slot=skeleton]")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("puts what does not fit under More, and takes it back when the row grows", async () => {
    const user = userEvent.setup();
    renderStrip();
    expect(shown()).toEqual(["Add an event", "Add a transaction"]);

    // Exactly two buttons: no room is needed for More
    resizeTo(200);
    expect(shown()).toEqual(["Add an event", "Add a transaction"]);

    resizeTo(199);
    expect(shown()).toEqual(["More"]);

    resizeTo(1000);
    expect(shown()).toEqual(["Add an event", "Add a transaction"]);

    resizeTo(150);
    await user.click(screen.getByRole("button", { name: "More" }));
    expect(screen.getAllByRole("menuitem").map(({ textContent }) => textContent)).toEqual([
      "Add an event",
      "Add a transaction",
    ]);
    await user.click(screen.getByRole("menuitem", { name: "Add a transaction" }));
    expect(screen.getByLabelText("address")).toHaveTextContent("/planning/budget/transactions?add=1");
  });

  it("measures the new buttons after other actions were chosen", () => {
    const { rerender } = renderStrip({ ids: ["addEvent"] });
    rerender(<QuickActions ids={["addTransaction"]} />);
    expect(shown()).toEqual(["Add a transaction"]);

    resizeTo(99);
    expect(shown()).toEqual(["More"]);
  });

  it("opens the app's form from the strip and from More, and stays where it is after a save", async () => {
    const user = userEvent.setup();
    renderStrip();

    await user.click(screen.getByRole("button", { name: "Add an event" }));
    expect(await screen.findByRole("dialog", { name: "Event form" })).toBeInTheDocument();
    expect(vi.mocked(loadRemote).mock.calls).toEqual([["planning/AddEventForm"]]);

    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("address")).toHaveTextContent(/^\/$/);

    resizeTo(100);
    await user.click(screen.getByRole("button", { name: "More" }));
    await user.click(screen.getByRole("menuitem", { name: "Add an event" }));
    expect(await screen.findByRole("dialog", { name: "Event form" })).toBeInTheDocument();
  });

  it("leads to Transactions with the add form open", async () => {
    const user = userEvent.setup();
    renderStrip();

    await user.click(screen.getByRole("link", { name: "Add a transaction" }));
    expect(screen.getByLabelText("address")).toHaveTextContent("/planning/budget/transactions?add=1");
    expect(loadRemote).not.toHaveBeenCalled();
  });

  it("shows a dialog while the form loads, which can be closed", async () => {
    vi.mocked(loadRemote).mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    renderStrip();

    await user.click(screen.getByRole("button", { name: "Add an event" }));
    const dialog = await screen.findByRole("dialog", { name: "Add an event" });
    await user.click(within(dialog).getByRole("button", { name: /close/i }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows the error in the dialog when the form fails to load, and tries again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(loadRemote).mockRejectedValue(new TypeError("Failed to fetch"));
    const user = userEvent.setup();
    renderStrip();

    await user.click(screen.getByRole("button", { name: "Add an event" }));
    expect(await screen.findByText("The form could not be loaded")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Add an event" })).toBeInTheDocument();

    // Still failing
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("The form could not be loaded")).toBeInTheDocument();

    vi.mocked(loadRemote).mockResolvedValue({ default: FakeForm });
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("dialog", { name: "Event form" })).toBeInTheDocument();
    expect(screen.queryByText("The form could not be loaded")).not.toBeInTheDocument();
  });

  it("loads a form that failed anew when its dialog is closed and the action clicked again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(loadRemote).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const user = userEvent.setup();
    renderStrip();

    await user.click(screen.getByRole("button", { name: "Add an event" }));
    await screen.findByText("The form could not be loaded");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Add an event" }));
    expect(await screen.findByRole("dialog", { name: "Event form" })).toBeInTheDocument();
  });

  it("shows Add an expense and Settle up, which open their own forms", async () => {
    serveCheck(undefined);
    const user = userEvent.setup();
    renderStrip({ ids: ["addExpense", "settleUp"] });
    expect(shown()).toEqual(["Add an expense", "Settle up"]);

    await user.click(screen.getByRole("button", { name: "Add an expense" }));
    expect(await screen.findByRole("dialog", { name: "Event form" })).toBeInTheDocument();
    expect(loadRemote).toHaveBeenLastCalledWith("planning/AddExpenseForm");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await user.click(screen.getByRole("button", { name: "Settle up" }));
    expect(await screen.findByRole("dialog", { name: "Event form" })).toBeInTheDocument();
    expect(loadRemote).toHaveBeenLastCalledWith("planning/AddSettlementForm");
  });

  it("shows Record a print and Add a spool of the Spooler, each with its own form and check", async () => {
    vi.mocked(loadRemote).mockImplementation((id) => {
      const Check = ({ onReasonChange }: QuickActionCheckProps) => {
        useEffect(() => onReasonChange?.(id === "tools/ActiveSpoolCheck" ? "Add a spool first" : undefined), [onReasonChange]);
        return null;
      };
      return Promise.resolve({ default: id?.endsWith("Check") ? Check : FakeForm });
    });
    const user = userEvent.setup();
    renderStrip({ ids: ["recordPrint", "addSpool"] });
    expect(shown()).toEqual(["Record a print", "Add a spool"]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Record a print" })).toHaveAttribute("aria-disabled", "true"));
    expect(screen.getByRole("button", { name: "Add a spool" })).not.toHaveAttribute("aria-disabled");

    await user.click(screen.getByRole("button", { name: "Add a spool" }));
    expect(await screen.findByRole("dialog", { name: "Event form" })).toBeInTheDocument();
    expect(loadRemote).toHaveBeenLastCalledWith("tools/AddSpoolForm");
  });

  describe("an action that lacks something", () => {
    const REASON = "Create a split group first";
    const expense = () => screen.getByRole("button", { name: "Add an expense" });
    const greyedOut = async () => waitFor(() => expect(expense()).toHaveAttribute("aria-disabled", "true"));

    it("is greyed out but focusable, and shows the reason on focus, hover and a tap instead of the form", async () => {
      serveCheck(REASON);
      const user = userEvent.setup();
      renderStrip({ ids: ["addExpense", "addEvent"] });
      await greyedOut();
      expect(screen.getByRole("button", { name: "Add an event" })).not.toHaveAttribute("aria-disabled");
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

      await user.tab();
      expect(expense()).toHaveFocus();
      expect(await screen.findByRole("tooltip")).toHaveTextContent(REASON);
      expect(expense()).toHaveAccessibleDescription(REASON);
      await user.keyboard("{Enter}");
      expect(screen.getByRole("tooltip")).toBeInTheDocument();
      await user.tab();
      await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());

      await user.hover(expense());
      expect(await screen.findByRole("tooltip")).toHaveTextContent(REASON);
      await user.unhover(expense());
      await user.click(document.body);
      await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());

      await user.pointer({ keys: "[TouchA]", target: expense() });
      expect(await screen.findByRole("tooltip")).toHaveTextContent(REASON);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(loadRemote).not.toHaveBeenCalledWith("planning/AddExpenseForm");
    });

    it("says why under More too, and the menu stays open", async () => {
      serveCheck(REASON);
      const user = userEvent.setup();
      renderStrip({ ids: ["addExpense", "addEvent"] });
      await greyedOut();
      resizeTo(100);
      await user.click(screen.getByRole("button", { name: "More" }));

      const item = screen.getByRole("menuitem", { name: "Add an expense" });
      expect(item).toHaveAttribute("aria-disabled", "true");
      await user.keyboard("{ArrowDown}");
      expect(item).toHaveFocus();
      expect(await screen.findByRole("tooltip")).toHaveTextContent(REASON);
      await user.click(item);
      expect(screen.getByRole("tooltip")).toHaveTextContent(REASON);
      expect(item).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("stays active while the check is not known or cannot be loaded", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.mocked(loadRemote).mockImplementation((id) =>
        id === "planning/SplitGroupCheck" ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve({ default: FakeForm }),
      );
      const user = userEvent.setup();
      renderStrip({ ids: ["addExpense"] });
      await waitFor(() => expect(loadRemote).toHaveBeenCalledWith("planning/SplitGroupCheck"));

      expect(expense()).not.toHaveAttribute("aria-disabled");
      await user.click(expense());
      expect(await screen.findByRole("dialog", { name: "Event form" })).toBeInTheDocument();
    });

    it("becomes active once nothing is missing", async () => {
      let report: QuickActionCheckProps["onReasonChange"];
      const Check = ({ onReasonChange }: QuickActionCheckProps) => {
        report = onReasonChange;
        return null;
      };
      vi.mocked(loadRemote).mockResolvedValue({ default: Check });
      renderStrip({ ids: ["addExpense"] });
      await waitFor(() => expect(report).toBeDefined());
      act(() => report?.(REASON));
      await greyedOut();
      act(() => expense().focus());
      expect(await screen.findByRole("tooltip")).toBeInTheDocument();

      act(() => report?.(undefined));
      expect(expense()).not.toHaveAttribute("aria-disabled");
      expect(expense()).toHaveFocus();
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });
  });
});
