import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SpoolItem } from "./SpoolItem";
import type { FilamentSpool, SpoolPrint } from "../../../api/spools";

let lastPrint: SpoolPrint | null = { id: "print-1", usedWeight: 10, createdAt: 1700000000000 };

vi.mock("../../../hooks", () => ({
  useToolsTranslations: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
  useGetLastSpoolPrintQuery: () => ({ data: lastPrint }),
}));

const mockSpool: FilamentSpool = {
  finishedAt: null,
  createdAt: 1700000000000,
  id: "spool-1",
  userId: "user-1",
  templateId: null,
  name: "My Spool",
  material: "PLA",
  type: "Basic",
  colorName: "Jade White",
  colorHex: "#ffffff",
  initialWeight: 1000,
  currentWeight: 750,
  isFinished: false,
};

const actions = {
  onRecordPrint: vi.fn(),
  onEdit: vi.fn(),
  onMarkFinished: vi.fn(),
  onDelete: vi.fn(),
  onViewHistory: vi.fn(),
  onUndoLastPrint: vi.fn(),
};

const renderItem = (spool: Partial<FilamentSpool> = {}) =>
  render(<SpoolItem spool={{ ...mockSpool, ...spool }} {...actions} />);

const openMenu = () => userEvent.click(screen.getByRole("button", { name: "spooler.common.moreOptions" }));

describe("SpoolItem", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    lastPrint = { id: "print-1", usedWeight: 10, createdAt: 1700000000000 };
  });

  it("shows the spool's name, filament and weight left", () => {
    renderItem({ currentWeight: 750.5 });

    expect(screen.getByRole("heading", { name: "My Spool" })).toBeInTheDocument();
    expect(screen.getByText("PLA Basic · Jade White")).toBeInTheDocument();
    expect(screen.getByText("750.5 g")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "spooler.spools.remainingOf" })).toBeInTheDocument();
  });

  it("warns by colour below 100 g", () => {
    const { unmount } = renderItem({ currentWeight: 99.9 });
    expect(screen.getByText("99.9 g")).toHaveClass("text-warning-text");
    unmount();

    renderItem({ currentWeight: 100 });
    expect(screen.getByText("100 g")).not.toHaveClass("text-warning-text");
  });

  it("records a print from the card's button", async () => {
    renderItem();

    await userEvent.click(screen.getByRole("button", { name: "spooler.spools.recordPrint: My Spool" }));

    expect(actions.onRecordPrint).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["spooler.spools.printHistory", "onViewHistory"],
    ["spooler.spools.undoLastPrint", "onUndoLastPrint"],
    ["spooler.spools.editSpool", "onEdit"],
    ["spooler.spools.markFinished", "onMarkFinished"],
    ["spooler.spools.deleteSpool", "onDelete"],
  ] as const)("calls the action of the menu item %s", async (item, action) => {
    renderItem();

    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: item }));

    expect(actions[action]).toHaveBeenCalledTimes(1);
  });

  it("disables undo when the spool has no prints", async () => {
    lastPrint = null;
    renderItem();

    await openMenu();

    expect(await screen.findByRole("menuitem", { name: "spooler.spools.undoLastPrint" })).toHaveAttribute("aria-disabled", "true");
  });

  it("uses the catalog hex for a catalog colour, whatever hex is stored", () => {
    const { container } = renderItem({ colorHex: "#123456" });

    // PLA / Basic / Jade White is #f9f6f0 in the catalog
    expect(container.querySelector('circle[fill="#f9f6f0"]')).not.toBeNull();
  });

  it("keeps the stored hex of a custom colour, white included", () => {
    const { container, unmount } = renderItem({ colorName: "CustomColor", colorHex: "#123456" });
    expect(container.querySelector('circle[fill="#123456"]')).not.toBeNull();
    unmount();

    const white = renderItem({ colorName: "CustomColor", colorHex: "#ffffff" });
    expect(white.container.querySelector('circle[fill="#ffffff"]')).not.toBeNull();
  });
});
