import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FinishedSpoolItem } from "./FinishedSpoolItem";
import type { FilamentSpool } from "../../../api/spools";

vi.mock("../../../hooks", () => ({
  useToolsTranslations: () => ({
    t: (key: string, opt?: Record<string, unknown>) => (opt?.date ? `${key}:${opt.date}` : key),
    i18n: { language: "pl" },
  }),
}));

const mockSpool: FilamentSpool = {
  finishedAt: null,
  createdAt: 1700000000000,
  id: "spool-fin-1",
  userId: "user-1",
  templateId: null,
  name: "Empty Spool",
  material: "PETG",
  type: "HF",
  colorName: "Black",
  colorHex: "#000000",
  initialWeight: 1000,
  currentWeight: 0,
  isFinished: true,
};

describe("FinishedSpoolItem", () => {
  it("shows the filament and the day the spool ran out", () => {
    const finishedAt = new Date(2026, 11, 2).getTime();
    render(<FinishedSpoolItem spool={{ ...mockSpool, finishedAt }} onClone={vi.fn()} onDelete={vi.fn()} onViewHistory={vi.fn()} />);

    expect(screen.getByText("Empty Spool")).toBeInTheDocument();
    expect(screen.getByText("PETG HF · spooler.spools.finishedOn:2.12.2026")).toBeInTheDocument();
  });

  it("leaves the date out when it is unknown", () => {
    render(<FinishedSpoolItem spool={mockSpool} onClone={vi.fn()} onDelete={vi.fn()} onViewHistory={vi.fn()} />);

    expect(screen.getByText("PETG HF · spooler.spools.finished")).toBeInTheDocument();
  });

  it("adds the same spool, and offers history and delete in the menu", async () => {
    const user = userEvent.setup();
    const onViewHistory = vi.fn();
    const onClone = vi.fn();
    const onDelete = vi.fn();
    render(<FinishedSpoolItem spool={mockSpool} onClone={onClone} onDelete={onDelete} onViewHistory={onViewHistory} />);
    const menu = screen.getByRole("button", { name: "spooler.common.moreOptions" });

    await user.click(screen.getByRole("button", { name: "spooler.spools.addSame: Empty Spool" }));
    expect(onClone).toHaveBeenCalledTimes(1);

    await user.click(menu);
    await user.click(await screen.findByRole("menuitem", { name: "spooler.spools.printHistory" }));
    expect(onViewHistory).toHaveBeenCalledTimes(1);

    await user.click(menu);
    await user.click(await screen.findByRole("menuitem", { name: "spooler.spools.deleteSpool" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});
