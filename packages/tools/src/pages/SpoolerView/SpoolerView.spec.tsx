import React from "react";
import { beforeEach, describe, it, expect, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { createMockUser, renderWithProviders } from "@flaner/test-utils";
import userEvent from "@testing-library/user-event";
import { SpoolerView } from "./SpoolerView";
import type { FilamentSpool } from "../../api/spools";
import type { FilamentTemplate } from "../../api/templates";

const mockSpools: FilamentSpool[] = [
  {
    finishedAt: null,
    createdAt: 1700000000000,
    id: "spool-1",
    userId: "user-1",
    templateId: "tmpl-1",
    name: "Spool Alpha",
    material: "PLA",
    type: "Basic",
    colorName: "Jade White",
    colorHex: "#ffffff",
    initialWeight: 1000,
    currentWeight: 750,
    isFinished: false,
  },
];

const mockTemplates: FilamentTemplate[] = [
  {
    createdAt: 1700000000000,
    id: "tmpl-1",
    userId: "user-1",
    material: "PLA",
    type: "Basic",
    colorName: "Jade White",
    colorHex: "#ffffff",
    defaultWeight: 1000,
  },
];

let currentTemplates: FilamentTemplate[] | undefined = mockTemplates;
let currentSpools: FilamentSpool[] | undefined = mockSpools;
let isError = false;
let isTemplatesError = false;

vi.mock("../../hooks", () => ({
  useGetAssociatedSpoolsQuery: () => ({ data: [], isLoading: false }),
  useToolsTranslations: () => ({
    t: (key: string, opt?: Record<string, unknown>) => {
      if (opt?.weight) return `${key}:${opt.count}:${opt.weight}`;
      return key;
    },
    i18n: { language: "en" },
  }),
  useGetSpoolsQuery: () => ({ data: currentSpools, isError }),
  useGetTemplatesQuery: () => ({ data: currentTemplates, isError: isError || isTemplatesError }),
  useGetStartupWasteQuery: () => ({ data: 1.5, isLoading: false }),
  useUpdateStartupWasteMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useMarkSpoolAsFinishedMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useUndoLastPrintMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteSpoolMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useAddSpoolMutation: (options: { onSuccess: () => void }) => ({ mutate: () => options.onSuccess(), isPending: false }),
  useEditSpoolMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useRecordSpoolUsageMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useGetSpoolPrintsQuery: () => ({ data: [], isLoading: false }),
  useGetLastSpoolPrintQuery: () => ({ data: null }),
  useGetLookupMaterialsQuery: () => ({ data: [] }),
  useGetLookupTypesQuery: () => ({ data: [] }),
  useGetLookupColorsQuery: () => ({ data: [] }),
  useAddLookupMaterialMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteLookupMaterialMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useAddLookupTypeMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteLookupTypeMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useAddLookupColorMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteLookupColorMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useAddTemplateMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useEditTemplateMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteTemplateMutation: () => ({ mutate: vi.fn(), isPending: false }),
}));

const render = (ui: React.ReactElement) => renderWithProviders(ui, { user: createMockUser({ uid: "user-1" }) });

describe("SpoolerView", () => {
  beforeEach(() => {
    currentTemplates = mockTemplates;
    currentSpools = mockSpools;
    isError = false;
    isTemplatesError = false;
  });

  it("sums the weight of the active spools in the header", () => {
    currentSpools = [
      mockSpools[0],
      { ...mockSpools[0], id: "spool-2", currentWeight: 1455.5 },
      { ...mockSpools[0], id: "spool-3", currentWeight: 0, isFinished: true },
    ];
    render(<SpoolerView />);

    expect(screen.getByRole("heading", { level: 1, name: "spooler.title" })).toBeInTheDocument();
    expect(screen.getByText("spooler.summary:2:2.21 kg")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "spooler.tabs.spools (2)" })).toBeInTheDocument();
  });

  it("opens the preferences", async () => {
    render(<SpoolerView />);

    await userEvent.click(screen.getByRole("button", { name: "spooler.settings.preferences" }));

    expect(screen.getByRole("dialog", { name: "spooler.settings.title" })).toBeInTheDocument();
  });

  it("adds a spool on the shelf and a template on the templates tab", async () => {
    render(<SpoolerView />);

    await userEvent.click(screen.getByRole("button", { name: "spooler.spools.addSpool" }));
    expect(screen.getByRole("dialog", { name: "spooler.spools.addSpool" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("tab", { name: "spooler.tabs.templates (1)" }));
    await userEvent.click(screen.getByRole("button", { name: "spooler.templates.addTemplate" }));
    expect(screen.getByRole("dialog", { name: "spooler.templates.addTemplate" })).toBeInTheDocument();
  });

  it("opens the spool form filled in from a template's row", async () => {
    render(<SpoolerView />);

    await userEvent.click(screen.getByRole("tab", { name: "spooler.tabs.templates (1)" }));
    await userEvent.click(screen.getByRole("button", { name: "spooler.spools.addSpool: PLA Basic · Jade White" }));

    const dialog = screen.getByRole("dialog", { name: "spooler.spools.addSpool" });
    expect(within(dialog).getByLabelText("spooler.spools.spoolName")).toHaveValue("PLA Basic Jade White");
    expect(within(dialog).getByLabelText("spooler.spools.currentWeight")).toHaveValue(1000);
  });

  it("starts with one task, adding a template, when there is nothing yet", async () => {
    currentSpools = [];
    currentTemplates = [];
    render(<SpoolerView />);

    expect(screen.getByRole("heading", { name: "spooler.start.title" })).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "spooler.templates.addTemplate" }));

    expect(screen.getByRole("dialog", { name: "spooler.templates.addTemplate" })).toBeInTheDocument();
  });

  it("offers a template instead of a spool when every template is gone", () => {
    currentTemplates = [];
    render(<SpoolerView />);

    expect(screen.getByRole("article", { name: "Spool Alpha" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "spooler.templates.addTemplate" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "spooler.spools.addSpool" })).not.toBeInTheDocument();
  });

  it("does not show the empty state while loading or after a failed load", () => {
    currentSpools = undefined;
    const { rerender } = render(<SpoolerView />);
    expect(screen.queryByRole("heading", { name: "spooler.start.title" })).not.toBeInTheDocument();
    expect(screen.queryByText("errors.fetchError")).not.toBeInTheDocument();

    isError = true;
    rerender(<SpoolerView />);
    expect(screen.getByText("errors.fetchError")).toBeInTheDocument();
  });

  it("filters the shelf by material, and shows everything again when the material is gone", async () => {
    currentSpools = [...mockSpools, { ...mockSpools[0], id: "spool-2", name: "Spool Beta", material: "PETG" }];
    const { rerender } = render(<SpoolerView />);

    await userEvent.click(screen.getByRole("button", { name: "PETG · 1" }));
    expect(screen.getByRole("button", { name: "PETG · 1" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("article")).toHaveAccessibleName("Spool Beta");

    currentSpools = [...mockSpools, { ...mockSpools[0], id: "spool-3", name: "Spool Gamma", material: "ABS" }];
    rerender(<SpoolerView />);
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "spooler.filter.all" })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows every material again after adding a spool, so a filter does not hide it", async () => {
    currentSpools = [...mockSpools, { ...mockSpools[0], id: "spool-2", name: "Spool Beta", material: "PETG" }];
    render(<SpoolerView />);
    await userEvent.click(screen.getByRole("button", { name: "PETG · 1" }));

    await userEvent.click(screen.getByRole("tab", { name: "spooler.tabs.templates (1)" }));
    await userEvent.click(screen.getByRole("button", { name: "spooler.spools.addSpool: PLA Basic · Jade White" }));
    await userEvent.click(screen.getByRole("button", { name: "spooler.spools.addSpool" }));
    await userEvent.click(await screen.findByRole("tab", { name: "spooler.tabs.spools (2)" }));

    expect(screen.getAllByRole("article")).toHaveLength(2);
  });

  it("keeps the shelf usable when only the templates fail to load", async () => {
    currentTemplates = undefined;
    isTemplatesError = true;
    render(<SpoolerView />);

    expect(screen.getByRole("article", { name: "Spool Alpha" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "spooler.tabs.templates" }));
    expect(screen.getByText("errors.fetchError")).toBeInTheDocument();
  });

  it("has no filter with a single material", () => {
    render(<SpoolerView />);

    expect(screen.queryByRole("group", { name: "spooler.filter.label" })).not.toBeInTheDocument();
  });
});
