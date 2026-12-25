import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, createTestQueryClient, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/tools.json";
import * as settingsApi from "../../api/settings/endpoints";
import * as spoolsApi from "../../api/spools/endpoints";
import type { FilamentSpool } from "../../api/spools";
import * as templatesApi from "../../api/templates/endpoints";
import type { FilamentTemplate } from "../../api/templates";
import { RecordPrintForm, type RecordPrintFormProps } from "./RecordPrintForm";

vi.mock("../../api/spools/endpoints", () => ({ fetchActiveSpools: vi.fn(), recordSpoolUsage: vi.fn(), addSpool: vi.fn() }));
vi.mock("../../api/settings/endpoints", () => ({ getStartupWaste: vi.fn() }));
vi.mock("../../api/templates/endpoints", () => ({ fetchTemplates: vi.fn() }));

const spool = (id: string, currentWeight: number): FilamentSpool => ({
  id,
  userId: "me",
  templateId: "matte",
  name: `Spool ${id}`,
  initialWeight: 1000,
  currentWeight,
  isFinished: false,
  finishedAt: null,
  createdAt: 1,
  material: "PLA",
  type: "Matte",
  colorName: "Charcoal",
  colorHex: "#333333",
});
const white = spool("white", 86.5);
const red = spool("red", 965);

const template: FilamentTemplate = {
  id: "matte",
  userId: "me",
  material: "PLA",
  type: "Matte",
  colorName: "Charcoal",
  colorHex: "#333333",
  defaultWeight: 1000,
  createdAt: 1,
};

const onOpenChange = vi.fn();
const renderForm = (props: RecordPrintFormProps = {}, queryClient = createTestQueryClient()) =>
  renderWithProviders(<RecordPrintForm open onOpenChange={onOpenChange} {...props} />, {
    i18nInstance: createTestI18n({ en: { tools: en } }),
    user: createMockUser({ uid: "me" }),
    queryClient,
  });

const openSpools = async (user: ReturnType<typeof userEvent.setup>) => {
  (await screen.findByLabelText("Spool")).focus();
  await user.keyboard("{ArrowDown}");
};
const weight = () => screen.findByLabelText("Model weight from the slicer");
const save = () => screen.getByRole("button", { name: "Record Print" });

describe("RecordPrintForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(settingsApi.getStartupWaste).mockResolvedValue(2);
    vi.mocked(templatesApi.fetchTemplates).mockResolvedValue([template]);
    vi.mocked(spoolsApi.fetchActiveSpools).mockResolvedValue([white, red]);
    vi.mocked(spoolsApi.recordSpoolUsage).mockResolvedValue({ spool: white, carryover: 0 });
  });
  afterEach(() => onlineManager.setOnline(true));

  it("selects the only spool at once, records the print on it and asks to be closed", async () => {
    vi.mocked(spoolsApi.fetchActiveSpools).mockResolvedValue([white]);
    const user = userEvent.setup();
    renderForm();
    await user.type(await weight(), "10");
    await user.click(save());

    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => expect(spoolsApi.recordSpoolUsage).toHaveBeenCalledWith("white", 12));
  });

  it("with several lets the user pick, each with what is left on it, and keeps the typed weight", async () => {
    const user = userEvent.setup();
    renderForm();
    await openSpools(user);
    expect(screen.getByRole("button", { name: "Record Print" })).toBeDisabled();
    expect(screen.getAllByRole("option").map(({ textContent }) => textContent)).toEqual(["Spool white86.5 g", "Spool red965 g"]);

    await user.click(screen.getByRole("option", { name: /white/ }));
    await user.type(await weight(), "10");
    await openSpools(user);
    await user.click(screen.getByRole("option", { name: /red/ }));
    expect(await weight()).toHaveValue(10);
    await user.click(save());
    await waitFor(() => expect(spoolsApi.recordSpoolUsage).toHaveBeenCalledWith("red", 12));
  });

  it("opens with the given spool chosen", async () => {
    renderForm({ initialSpoolId: "red" });
    expect(await weight()).toBeInTheDocument();
    expect(screen.getByText("965 g left")).toBeInTheDocument();
  });

  it("chooses only once the current list is here, not from an old one", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["spooler", "spools", "me", "active"], [white]);
    let answer: (spools: FilamentSpool[]) => void = () => {};
    vi.mocked(spoolsApi.fetchActiveSpools).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderForm({}, queryClient);
    await waitFor(() => expect(spoolsApi.fetchActiveSpools).toHaveBeenCalled());
    expect(screen.queryByLabelText("Spool")).not.toBeInTheDocument();

    answer([white, red]);
    expect(await screen.findByLabelText("Spool")).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it("starts anew at every opening", async () => {
    const user = userEvent.setup();
    const { rerender } = renderForm();
    await openSpools(user);
    await user.click(screen.getByRole("option", { name: /red/ }));
    await user.type(await weight(), "10");

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    rerender(<RecordPrintForm open={false} onOpenChange={onOpenChange} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    rerender(<RecordPrintForm open onOpenChange={onOpenChange} initialSpoolId="white" />);
    expect(await weight()).toHaveValue(null);
    expect(screen.getByText("86.5 g left")).toBeInTheDocument();
  });

  it("a print that empties the spool offers the next one, with what did not fit taken from it", async () => {
    vi.mocked(spoolsApi.recordSpoolUsage).mockResolvedValue({
      spool: { ...white, currentWeight: 0, isFinished: true, finishedAt: 2 },
      carryover: 15.5,
    });
    const user = userEvent.setup();
    const { rerender } = renderForm({ initialSpoolId: "white" });
    await user.type(await weight(), "100");
    await user.click(save());
    rerender(<RecordPrintForm open={false} onOpenChange={onOpenChange} initialSpoolId="white" />);

    const prompt = await screen.findByRole("dialog", { name: "Spool is Finished!" });
    await user.click(within(prompt).getByRole("button", { name: "Add new spool" }));
    expect(await screen.findByLabelText("Left now")).toHaveValue(984.5);
    await user.click(screen.getByRole("button", { name: "Add Spool" }));
    await waitFor(() =>
      expect(spoolsApi.addSpool).toHaveBeenCalledWith(
        "me",
        { templateId: "matte", name: "Spool white", initialWeight: 1000, currentWeight: 984.5 },
        template,
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("when the templates for the next spool do not load, says so and keeps what did not fit for another try", async () => {
    vi.mocked(spoolsApi.recordSpoolUsage).mockResolvedValue({
      spool: { ...white, currentWeight: 0, isFinished: true, finishedAt: 2 },
      carryover: 15.5,
    });
    vi.mocked(templatesApi.fetchTemplates).mockRejectedValueOnce(new Error("unavailable"));
    const user = userEvent.setup();
    const { rerender } = renderForm({ initialSpoolId: "white" });
    await user.type(await weight(), "100");
    await user.click(save());
    rerender(<RecordPrintForm open={false} onOpenChange={onOpenChange} initialSpoolId="white" />);
    await user.click(await screen.findByRole("button", { name: "Add new spool" }));

    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Left now")).toHaveValue(984.5);
  });

  it("asks for the spools at every opening, so one added elsewhere in the meantime is not missed", async () => {
    vi.mocked(spoolsApi.fetchActiveSpools).mockResolvedValue([white]);
    const { rerender } = renderForm();
    await weight();
    rerender(<RecordPrintForm open={false} onOpenChange={onOpenChange} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    vi.mocked(spoolsApi.fetchActiveSpools).mockResolvedValue([white, red]);
    rerender(<RecordPrintForm open onOpenChange={onOpenChange} />);
    expect(await screen.findByText("Choose a spool")).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it("the next print can be recorded while the previous one is still being saved", async () => {
    vi.mocked(spoolsApi.recordSpoolUsage).mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    const { rerender } = renderForm({ initialSpoolId: "white" });
    await user.type(await weight(), "10");
    await user.click(save());
    rerender(<RecordPrintForm open={false} onOpenChange={onOpenChange} initialSpoolId="white" />);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    rerender(<RecordPrintForm open onOpenChange={onOpenChange} initialSpoolId="red" />);
    await user.type(await weight(), "20");
    await user.click(save());
    await waitFor(() => expect(spoolsApi.recordSpoolUsage).toHaveBeenLastCalledWith("red", 22));
  });

  it("without an unfinished spool explains what is missing and leads to the Spooler", async () => {
    vi.mocked(spoolsApi.fetchActiveSpools).mockResolvedValue([]);
    renderForm();
    expect(await screen.findByText("Add a spool first")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the Spooler" })).toHaveAttribute("href", "/tools/spooler");
  });

  it("offline, does not claim that there are no spools", async () => {
    onlineManager.setOnline(false);
    renderForm();
    expect(await screen.findByText("Not available offline")).toBeInTheDocument();
  });
});
