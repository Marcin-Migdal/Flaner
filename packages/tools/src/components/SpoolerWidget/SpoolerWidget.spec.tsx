import { Component, type ReactNode } from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import type { WidgetProps } from "@flaner/shared/types";
import en from "../../../public/locales/en/tools.json";
import pl from "../../../public/locales/pl/tools.json";
import * as spoolsApi from "../../api/spools/endpoints";
import type { FilamentSpool } from "../../api/spools";
import { SpoolerWidget } from "./SpoolerWidget";

vi.mock("../../api/spools/endpoints", () => ({ fetchActiveSpools: vi.fn(), fetchHasSpools: vi.fn(), recordSpoolUsage: vi.fn() }));
vi.mock("../../api/settings/endpoints", () => ({ getStartupWaste: vi.fn(async () => 2) }));

const spool = (name: string, currentWeight: number, overrides: Partial<FilamentSpool> = {}): FilamentSpool => ({
  id: name,
  userId: "user-1",
  templateId: null,
  name,
  initialWeight: 1000,
  currentWeight,
  isFinished: false,
  finishedAt: null,
  createdAt: 1,
  material: "PLA",
  type: "Matte",
  colorName: "Charcoal",
  colorHex: "#000000",
  ...overrides,
});

// As the endpoint returns them: the fewest grams first
const spools = [
  spool("White", 86.5),
  spool("Black", 140),
  spool("Outdoor", 199, { material: "PETG", type: "Basic" }),
  spool("Grey", 200),
  spool("Red", 965),
];

// Content heights Start passes: 3 desktop rows and 2 phone rows
const DESKTOP_3_ROWS = 13;
const PHONE_2_ROWS = 6.75;

const setup = (active: FilamentSpool[], hasSpools = true) => {
  vi.mocked(spoolsApi.fetchActiveSpools).mockResolvedValue(active);
  vi.mocked(spoolsApi.fetchHasSpools).mockResolvedValue(hasSpools);
};

const renderWidget = (props: WidgetProps = {}, lng = "en") => {
  const i18n = createTestI18n({ en: { tools: en }, pl: { tools: pl } });
  void i18n.changeLanguage(lng);
  return renderWithProviders(<SpoolerWidget size="medium" contentHeight={DESKTOP_3_ROWS} {...props} />, {
    i18nInstance: i18n,
    user: createMockUser({ uid: "user-1" }),
  });
};

/** The text of each row, without its button */
const rows = async () =>
  (await screen.findAllByRole("listitem")).map((row) => within(row).getByRole("link").textContent);

describe("SpoolerWidget", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("medium: lists the spools with the name and the grams, those under 20% marked as running low", async () => {
    setup(spools);
    renderWidget();

    expect(await rows()).toEqual(["WhiteRunning low86.5 g", "BlackRunning low140 g", "OutdoorRunning low199 g", "Grey200 g"]);
  });

  it("large: adds the material", async () => {
    setup(spools);
    renderWidget({ size: "large" });

    expect((await rows())[2]).toBe("OutdoorPETG BasicRunning low199 g");
  });

  it("small: the number running low and the spool with the least left, further ones as rows when it is higher", async () => {
    setup(spools);
    const { rerender } = renderWidget({ size: "small", contentHeight: PHONE_2_ROWS });

    expect(await rows()).toEqual(["3 spools running lowWhite86.5 gof 1000 g"]);

    rerender(<SpoolerWidget size="small" contentHeight={DESKTOP_3_ROWS} />);
    expect(await rows()).toEqual(["3 spools running lowWhite86.5 gof 1000 g", "BlackRunning low140 g", "OutdoorRunning low199 g"]);
  });

  it("small: says that nothing is running low", async () => {
    setup([spool("Grey", 412)]);
    renderWidget({ size: "small" });

    expect(await rows()).toEqual(["Nothing is running lowGrey412 gof 1000 g"]);
  });

  it.each(["small", "medium", "large"] as const)("%s: every row opens the Spooler", async (size) => {
    setup(spools);
    renderWidget({ size });

    const links = await screen.findAllByRole("link");
    expect(links.length).toBeGreaterThan(1);
    links.forEach((link) => expect(link).toHaveAttribute("href", "/tools/spooler"));
  });

  it.each(["medium", "large"] as const)("%s: every spool has Record Print, at the lowest height too", async (size) => {
    setup(spools);
    renderWidget({ size, contentHeight: PHONE_2_ROWS });

    await rows();
    expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual([
      "Record Print: White",
      "Record Print: Black",
    ]);
  });

  it("small: has no buttons", async () => {
    setup(spools);
    renderWidget({ size: "small" });

    await rows();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("Record Print opens the form with that spool, and the widget then shows the new weight", async () => {
    setup(spools);
    const user = userEvent.setup();
    renderWidget();
    await user.click(await screen.findByRole("button", { name: "Record Print: Grey" }));
    expect(await screen.findByText("200 g left")).toBeInTheDocument();
    await user.type(await screen.findByLabelText("Model weight from the slicer"), "48");

    const printed = spool("Grey", 150);
    vi.mocked(spoolsApi.recordSpoolUsage).mockResolvedValue({ spool: printed, carryover: 0 });
    vi.mocked(spoolsApi.fetchActiveSpools).mockResolvedValue([printed]);
    await user.click(screen.getByRole("button", { name: "Record Print" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(spoolsApi.recordSpoolUsage).toHaveBeenCalledWith("Grey", 50);
    await waitFor(async () => expect(await rows()).toEqual(["GreyRunning low150 g"]));
  });

  it("shows whole rows only and reports the length of the whole list while it does not fit", async () => {
    setup(spools);
    const onHeaderChange = vi.fn();
    const { rerender } = renderWidget({ onHeaderChange });

    expect(await rows()).toHaveLength(4);
    expect(onHeaderChange).toHaveBeenLastCalledWith({ allCount: 5 });

    rerender(<SpoolerWidget size="medium" contentHeight={19} onHeaderChange={onHeaderChange} />);
    expect(await rows()).toHaveLength(5);
    expect(onHeaderChange).toHaveBeenLastCalledWith({});
  });

  it("speaks Polish", async () => {
    setup(spools);
    renderWidget({ size: "small" }, "pl");

    expect(await rows()).toEqual(["3 szpule się kończąWhite86,5 gz 1000 g", "BlackKończy się140 g", "OutdoorKończy się199 g"]);
  });

  it("does not ask whether there are any spools while some are active", async () => {
    setup(spools);
    renderWidget();

    await rows();
    expect(spoolsApi.fetchHasSpools).not.toHaveBeenCalled();
  });

  it("never used: says so and leads to the Spooler", async () => {
    setup([], false);
    renderWidget({ skeleton: <p>Skeleton</p> });

    expect(await screen.findByText("You have no spools yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the Spooler" })).toHaveAttribute("href", "/tools/spooler");
  });

  it("only finished spools: says that none are active, without a button", async () => {
    setup([], true);
    renderWidget();

    expect(await screen.findByText("No active spools")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows Start's skeleton until it knows which of the two it is", async () => {
    setup([]);
    let answer: ((hasSpools: boolean) => void) | undefined;
    vi.mocked(spoolsApi.fetchHasSpools).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderWidget({ skeleton: <p>Skeleton</p> });

    await waitFor(() => expect(spoolsApi.fetchHasSpools).toHaveBeenCalled());
    expect(screen.getByText("Skeleton")).toBeInTheDocument();

    answer?.(false);
    expect(await screen.findByText("You have no spools yet")).toBeInTheDocument();
    expect(screen.queryByText("Skeleton")).not.toBeInTheDocument();
  });

  it("after a first spool is added, waits for the new answer instead of repeating the old empty one", async () => {
    setup([], false);
    const { queryClient } = renderWidget({ skeleton: <p>Skeleton</p> });
    await screen.findByText("You have no spools yet");

    let answer: ((active: FilamentSpool[]) => void) | undefined;
    vi.mocked(spoolsApi.fetchActiveSpools).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    // What every spool write does
    void queryClient.invalidateQueries({ queryKey: ["spooler", "spools", "user-1"] });
    expect(await screen.findByText("Skeleton")).toBeInTheDocument();
    expect(screen.queryByText("You have no spools yet")).not.toBeInTheDocument();

    answer?.(spools.slice(0, 1));
    expect(await rows()).toHaveLength(1);
  });

  it("offline, does not claim that there are no spools when none are saved on the device", async () => {
    setup([], false);
    const { queryClient } = renderWidget({ skeleton: <p>Skeleton</p>, isOffline: true });

    await waitFor(() => expect(spoolsApi.fetchActiveSpools).toHaveBeenCalled());
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(screen.getByText("Skeleton")).toBeInTheDocument();
  });

  it("offline, shows the spools saved on the device", async () => {
    setup(spools);
    renderWidget({ isOffline: true });

    expect(await rows()).toHaveLength(4);
  });

  it.each([
    ["the active spools", () => vi.mocked(spoolsApi.fetchActiveSpools).mockRejectedValue(new Error("unavailable"))],
    ["whether there are any", () => vi.mocked(spoolsApi.fetchHasSpools).mockRejectedValue(new Error("unavailable"))],
  ])("throws when it could not load %s, so that Start shows it, and marks its queries as a widget's", async (_name, fail) => {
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
    setup([]);
    fail();
    const { queryClient } = renderWithProviders(
      <Frame>
        <SpoolerWidget />
      </Frame>,
      { user: createMockUser({ uid: "user-1" }), onCaughtError },
    );
    const metas = queryClient.getQueryCache().getAll().map((query) => query.meta);

    expect(await screen.findByText("Failed")).toBeInTheDocument();
    expect(onCaughtError).toHaveBeenCalledWith(expect.objectContaining({ message: "unavailable" }), expect.anything());
    expect(metas).toEqual([{ widget: { id: "spooler", remote: "tools" } }, { widget: { id: "spooler", remote: "tools" } }]);
  });
});
