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

/** The app's module in place of the remote's; `report` is its listener */
let report: (items: WaitingItem[] | undefined) => void = () => {};
const serveItems = (initial: WaitingItem[] | undefined) => {
  const Items = ({ onItemsChange }: WaitingItemsProps) => {
    const [items, setItems] = useState(initial);
    useEffect(() => {
      report = setItems;
      onItemsChange?.(items);
    }, [items, onItemsChange]);
    return null;
  };
  return { default: Items };
};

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

describe("StartView: Waiting for you", () => {
  beforeEach(() => {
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
    vi.mocked(loadRemote).mockResolvedValue(serveItems([request("old", 1), ...requests(5).map((item) => ({ ...item, date: item.date + 1 }))]));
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
    vi.mocked(loadRemote).mockResolvedValue(serveItems(requests(5)));
    const widget = await renderStart();

    await waitFor(() => expect(rows(widget)).toHaveLength(2));
    expect(within(widget).getByRole("button", { name: "Accept: person-0" })).toBeInTheDocument();
  });

  it("answers in the row as the signed-in user, and drops the row when the app reports it gone", async () => {
    const user = userEvent.setup();
    let finish = () => {};
    answered.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    vi.mocked(loadRemote).mockResolvedValue(serveItems([request("kasia", 2), request("tomek", 1)]));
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
    vi.mocked(loadRemote).mockResolvedValue(serveItems([vote, request("ola pays back", 1, { amount: "84.50 zł" })]));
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
    vi.mocked(loadRemote).mockResolvedValue(serveItems([]));
    const widget = await renderStart(lng);

    expect(await within(widget).findByText(message)).toBeInTheDocument();
    expect(within(widget).queryByLabelText(/waiting|czeka/)).not.toBeInTheDocument();
  });

  it("shows the skeleton until the app has answered", async () => {
    vi.mocked(loadRemote).mockResolvedValue(serveItems(undefined));
    const widget = await renderStart();
    expect(widget.querySelector("[data-slot=skeleton]")).toBeInTheDocument();

    await waitFor(() => expect(loadRemote).toHaveBeenCalled());
    await act(async () => report(requests(1)));
    await waitFor(() => expect(rows(widget)).toHaveLength(1));
    expect(widget.querySelector("[data-slot=skeleton]")).not.toBeInTheDocument();
  });

  it("does not take an empty answer for the truth while offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    vi.mocked(loadRemote).mockResolvedValue(serveItems([]));
    const widget = await renderStart();

    expect(await within(widget).findByText("Not available offline", undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(within(widget).queryByText("Nothing is waiting for you")).not.toBeInTheDocument();
  });

  it("loads the app's module again after a failure, which is reported with that app", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(loadRemote).mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue(serveItems(requests(2)));
    const widget = await renderStart();

    await userEvent.click(await within(widget).findByRole("button", { name: "Try again" }));

    await waitFor(() => expect(rows(widget)).toHaveLength(2));
    expect(logError).toHaveBeenCalledWith("widget", expect.objectContaining({ name: "RemoteLoadError" }), {
      operation: "waiting",
      tags: { widget: "waiting", remote: "community" },
    });
  });

  it("has a plain title, as it belongs to no single app, and no count while editing", async () => {
    vi.mocked(loadRemote).mockResolvedValue(serveItems(requests(9)));
    const widget = await renderStart();
    await within(widget).findByLabelText("9 waiting");
    expect(within(widget).getByRole("heading", { name: "Waiting for you" })).toBeInTheDocument();
    expect(within(widget).queryByRole("link", { name: "Waiting for you" })).not.toBeInTheDocument();
    expect(within(widget).queryByRole("link", { name: /^All/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(within(widget).queryByLabelText("9 waiting")).not.toBeInTheDocument();
  });
});
