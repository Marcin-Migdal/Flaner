import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SpoolHistoryModal } from "./SpoolHistoryModal";
import type { FilamentSpool, SpoolPrint } from "../../../../api/spools";

const undoMutationMock = vi.fn();

// Newest first, as fetchSpoolPrints returns them
const mockPrints: SpoolPrint[] = [
  {
    id: "print-2",
    usedWeight: 20.5,
    createdAt: 1711900000000,
  },
  {
    id: "print-1",
    usedWeight: 45,
    createdAt: 1711800000000,
  },
];

let queryState = {
  data: mockPrints,
  isLoading: false,
  isError: false,
};

let mockLanguage = "en";

vi.mock("../../../../hooks", () => ({
  useToolsTranslations: () => ({
    t: (key: string, opt?: Record<string, unknown>) => {
      if (opt?.weight) return `${key}:${opt.weight}`;
      if (opt?.time) return `${key}:${opt.time}`;
      return key;
    },
    i18n: {
      get language() {
        return mockLanguage;
      },
    },
  }),
  useGetSpoolPrintsQuery: () => queryState,
  useUndoLastPrintMutation: (opts?: { onSuccess?: () => void }) => ({
    mutate: (vars: unknown) => {
      undoMutationMock(vars);
      opts?.onSuccess?.();
    },
    isPending: false,
  }),
}));

const mockSpool: FilamentSpool = {
  finishedAt: null,
  createdAt: 1700000000000,
  id: "spool-1",
  userId: "user-1",
  templateId: null,
  name: "Spool 1",
  material: "PLA",
  type: "Basic",
  colorName: "White",
  colorHex: "#ffffff",
  initialWeight: 1000,
  currentWeight: 500,
  isFinished: false,
};

describe("SpoolHistoryModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryState = {
      data: mockPrints,
      isLoading: false,
      isError: false,
    };
  });

  it("renders print history entries", () => {
    render(
      <SpoolHistoryModal
        isOpen={true}
        onClose={vi.fn()}
        spool={mockSpool}
      />
    );

    expect(screen.getByText("Spool 1")).toBeInTheDocument();
    expect(screen.getByText("−45 g")).toBeInTheDocument();
    expect(screen.getByText("−20.5 g")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /· 2 · spooler\.history\.total:65\.5 g/ })).toBeInTheDocument();
  });

  it("shows neither prints nor the empty message while loading, and a message when the load fails", () => {
    queryState = { data: [], isLoading: true, isError: false };
    const { rerender } = render(<SpoolHistoryModal isOpen={true} onClose={vi.fn()} spool={mockSpool} />);
    expect(screen.queryByText("spooler.history.empty")).not.toBeInTheDocument();

    queryState = { data: [], isLoading: false, isError: true };
    rerender(<SpoolHistoryModal isOpen={true} onClose={vi.fn()} spool={mockSpool} />);
    expect(screen.getByText("errors.fetchError")).toBeInTheDocument();
    expect(screen.queryByText("spooler.history.empty")).not.toBeInTheDocument();
  });

  it("shows the time of a print recorded today", () => {
    queryState = { data: [{ id: "print-3", usedWeight: 5, createdAt: Date.now() }], isLoading: false, isError: false };
    render(<SpoolHistoryModal isOpen={true} onClose={vi.fn()} spool={mockSpool} />);

    expect(screen.getByText(/^spooler\.history\.today:\d{2}:\d{2}/)).toBeInTheDocument();
  });

  it("renders empty history message when prints array is empty", () => {
    queryState = {
      data: [],
      isLoading: false,
      isError: false,
    };

    render(
      <SpoolHistoryModal
        isOpen={true}
        onClose={vi.fn()}
        spool={mockSpool}
      />
    );

    expect(screen.getByText("spooler.history.empty")).toBeInTheDocument();
  });

  it("offers undo only for the last print and undoes it after a confirmation", async () => {
    const user = userEvent.setup();

    render(
      <SpoolHistoryModal
        isOpen={true}
        onClose={vi.fn()}
        spool={mockSpool}
      />
    );

    await user.click(screen.getByRole("button", { name: "spooler.history.undo" }));

    const confirmBtn = screen.getByRole("button", { name: "spooler.spools.undoLastPrint" });
    await user.click(confirmBtn);

    expect(undoMutationMock).toHaveBeenCalledWith({
      spoolId: "spool-1",
      printId: "print-2",
    });
  });

  it("calls onClose when close button is clicked", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <SpoolHistoryModal
        isOpen={true}
        onClose={onClose}
        spool={mockSpool}
      />
    );

    const closeBtn = screen.getByRole("button", { name: /close/i });
    await user.click(closeBtn);

    expect(onClose).toHaveBeenCalled();
  });

  it("cancels confirmation popup when cancel is clicked", async () => {
    const user = userEvent.setup();

    render(
      <SpoolHistoryModal
        isOpen={true}
        onClose={vi.fn()}
        spool={mockSpool}
      />
    );

    await user.click(screen.getByRole("button", { name: "spooler.history.undo" }));

    const cancelBtn = screen.getByRole("button", { name: "spooler.common.cancel" });
    await user.click(cancelBtn);

    expect(undoMutationMock).not.toHaveBeenCalled();
  });

  it("calls onClose when modal is dismissed via Escape key", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <SpoolHistoryModal
        isOpen={true}
        onClose={onClose}
        spool={mockSpool}
      />
    );

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("formats weights and dates in the language of the app", () => {
    mockLanguage = "pl";
    render(
      <SpoolHistoryModal
        isOpen={true}
        onClose={vi.fn()}
        spool={mockSpool}
      />
    );

    expect(screen.getByText("−20,5 g")).toBeInTheDocument();
    expect(screen.getByText("31.03.2024")).toBeInTheDocument();
    mockLanguage = "en";
  });

  it("handles modal when isOpen is false", () => {
    render(
      <SpoolHistoryModal
        isOpen={false}
        onClose={vi.fn()}
        spool={mockSpool}
      />
    );
    expect(screen.queryByText("Spool 1")).not.toBeInTheDocument();
  });
});
