import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SpoolsTab } from "./SpoolsTab";
import type { FilamentSpool, RecordUsageResult } from "../../../api/spools";

const mockSpools: FilamentSpool[] = [
  {
    finishedAt: null,
    createdAt: 1700000000000,
    id: "spool-1",
    userId: "user-1",
    templateId: null,
    name: "Spool Alpha",
    material: "PLA",
    type: "Basic",
    colorName: "Jade White",
    colorHex: "#ffffff",
    initialWeight: 1000,
    currentWeight: 750,
    isFinished: false,
  },
  {
    finishedAt: null,
    createdAt: 1700000000000,
    id: "spool-2",
    userId: "user-1",
    templateId: null,
    name: "Spool Beta",
    material: "PETG",
    type: "HF",
    colorName: "Black",
    colorHex: "#000000",
    initialWeight: 1000,
    currentWeight: 0,
    isFinished: true,
  },
];

const markAsFinishedMutateMock = vi.fn();
const undoLastPrintMutateMock = vi.fn();
const deleteSpoolMutateMock = vi.fn();

let mockRecordUsageSuccessIsFinished = false;

vi.mock("../../../hooks", () => ({
  useToolsTranslations: () => ({
    t: (key: string, opt?: Record<string, unknown>) => {
      if (opt?.weight) return `${key}:${opt.weight}`;
      return key;
    },
    i18n: { language: "en" },
  }),
  useMarkSpoolAsFinishedMutation: (opts?: { onSuccess?: () => void }) => ({
    mutate: (vars: unknown) => {
      markAsFinishedMutateMock(vars);
      opts?.onSuccess?.();
    },
    isPending: false,
  }),
  useUndoLastPrintMutation: (opts?: { onSuccess?: () => void }) => ({
    mutate: (vars: unknown) => {
      undoLastPrintMutateMock(vars);
      opts?.onSuccess?.();
    },
    isPending: false,
  }),
  useDeleteSpoolMutation: (opts?: { onSuccess?: () => void }) => ({
    mutate: (vars: unknown) => {
      deleteSpoolMutateMock(vars);
      opts?.onSuccess?.();
    },
    isPending: false,
  }),
  useGetStartupWasteQuery: () => ({ data: 1.5, isLoading: false }),
  useRecordSpoolUsageMutation: (opts?: { onSuccess?: (result: RecordUsageResult) => void }) => ({
    mutate: () => {
      // The transaction read 380 g (another device printed meanwhile), not the 750 g the list shows
      opts?.onSuccess?.({
        spool: { ...mockSpools[0], currentWeight: mockRecordUsageSuccessIsFinished ? 0 : 248.5, isFinished: mockRecordUsageSuccessIsFinished },
        carryover: mockRecordUsageSuccessIsFinished ? 121.5 : 0,
      });
    },
    isPending: false,
  }),
  useGetSpoolPrintsQuery: () => ({ data: [], isLoading: false }),
  useGetLastSpoolPrintQuery: () => ({ data: { id: "print-1", usedWeight: 10, createdAt: null } }),
}));

const onOpenForm = vi.fn();
const onAddTemplate = vi.fn();

const tab = (props: Partial<React.ComponentProps<typeof SpoolsTab>> = {}) => (
  <SpoolsTab
    spools={mockSpools}
    material={null}
    hasTemplates
    onOpenForm={onOpenForm}
    onAddTemplate={onAddTemplate}
    {...props}
  />
);

const card = () => screen.getByRole("article", { name: "Spool Alpha" });
const finishedRow = () => within(screen.getByRole("list", { name: "spooler.spools.finishedSpools · 1" })).getByRole("listitem");

const chooseInMenu = async (container: HTMLElement, item: string) => {
  await userEvent.click(within(container).getByRole("button", { name: "spooler.common.moreOptions" }));
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
};

const recordPrint = async (weight: string) => {
  await userEvent.click(within(card()).getByRole("button", { name: /recordPrint/ }));
  const dialog = screen.getByRole("dialog", { name: "spooler.spools.recordPrint" });
  await userEvent.type(within(dialog).getByLabelText("spooler.spools.modelWeight"), weight);
  await userEvent.click(within(dialog).getByRole("button", { name: "spooler.spools.recordPrint" }));
};

describe("SpoolsTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRecordUsageSuccessIsFinished = false;
  });

  it("puts active spools on the shelf and finished ones in the list below", () => {
    render(tab());

    expect(card()).toBeInTheDocument();
    expect(finishedRow()).toHaveTextContent("Spool Beta");
    expect(screen.queryByRole("article", { name: "Spool Beta" })).not.toBeInTheDocument();
  });

  it("hides the finished section when it is empty", () => {
    render(tab({ spools: [mockSpools[0]] }));

    expect(screen.queryByText(/finishedSpools/)).not.toBeInTheDocument();
  });

  it("filters the shelf by material and leaves the finished spools alone", () => {
    const petg = { ...mockSpools[0], id: "spool-3", name: "Spool Gamma", material: "PETG" };
    render(tab({ spools: [...mockSpools, petg], material: "petg" }));

    expect(screen.getByRole("article")).toHaveAccessibleName("Spool Gamma");
    expect(finishedRow()).toHaveTextContent("Spool Beta");
  });

  it("offers to add a spool when the shelf is empty", async () => {
    render(tab({ spools: [mockSpools[1]] }));

    expect(screen.getByRole("heading", { name: "spooler.spools.emptyShelfTitle" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "spooler.spools.addSpool" }));

    expect(onOpenForm).toHaveBeenCalledWith({ mode: "add" });
  });

  it("asks for a template first when the shelf is empty and there is none", async () => {
    render(tab({ spools: [mockSpools[1]], hasTemplates: false }));

    await userEvent.click(screen.getByRole("button", { name: "spooler.templates.addTemplate" }));

    expect(onAddTemplate).toHaveBeenCalledTimes(1);
  });

  it("opens the edit form from the menu", async () => {
    render(tab());

    await chooseInMenu(card(), "spooler.spools.editSpool");

    expect(onOpenForm).toHaveBeenCalledWith({ mode: "edit", spool: mockSpools[0] });
  });

  it.each([
    ["spooler.spools.markFinished", markAsFinishedMutateMock, "spool-1"],
    ["spooler.spools.deleteSpool", deleteSpoolMutateMock, "spool-1"],
    ["spooler.spools.undoLastPrint", undoLastPrintMutateMock, { spoolId: "spool-1" }],
  ])("asks before %s", async (action, mutate, variables) => {
    render(tab());

    await chooseInMenu(card(), action);
    await userEvent.click(screen.getByRole("button", { name: "spooler.common.cancel" }));
    expect(mutate).not.toHaveBeenCalled();

    await chooseInMenu(card(), action);
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: action }));
    expect(mutate).toHaveBeenCalledWith(variables);
  });

  it("shows the live spool weight in the open history modal (#106)", async () => {
    const { rerender } = render(tab());

    await chooseInMenu(card(), "spooler.spools.printHistory");
    expect(within(screen.getByRole("dialog")).getAllByText("spooler.spools.remainingOf:750 g").length).toBeGreaterThan(0);

    // An undo restores the weight: the spools query delivers the updated spool
    rerender(tab({ spools: [{ ...mockSpools[0], currentWeight: 760 }, mockSpools[1]] }));

    expect(within(screen.getByRole("dialog")).getAllByText("spooler.spools.remainingOf:760 g").length).toBeGreaterThan(0);
  });

  it("adds the same spool again, full, from a finished one", async () => {
    render(tab());

    await userEvent.click(within(finishedRow()).getByRole("button", { name: /addSame/ }));

    expect(onOpenForm).toHaveBeenCalledWith({
      mode: "clone",
      prefill: { templateId: "", name: "Spool Beta", initialWeight: 1000, currentWeight: 1000 },
    });
  });

  it("deletes a finished spool and shows its history", async () => {
    render(tab());

    await chooseInMenu(finishedRow(), "spooler.spools.printHistory");
    expect(screen.getByRole("dialog", { name: "spooler.spools.printHistory" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    await chooseInMenu(finishedRow(), "spooler.spools.deleteSpool");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "spooler.spools.deleteSpool" }));
    expect(deleteSpoolMutateMock).toHaveBeenCalledWith("spool-2");
  });

  it("offers the next spool with the carryover from the transaction when a print empties one", async () => {
    mockRecordUsageSuccessIsFinished = true;
    render(tab());

    await recordPrint("500");
    await userEvent.click(screen.getByRole("button", { name: "spooler.spools.cloneConfirm" }));

    expect(onOpenForm).toHaveBeenCalledWith({
      mode: "clone",
      prefill: { templateId: "", name: "Spool Alpha", initialWeight: 1000, currentWeight: 878.5 },
    });
  });

  it("opens no form when the next spool is declined", async () => {
    mockRecordUsageSuccessIsFinished = true;
    render(tab());

    await recordPrint("500");
    await userEvent.click(screen.getByRole("button", { name: "spooler.spools.cloneDismiss" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onOpenForm).not.toHaveBeenCalled();
  });
});
