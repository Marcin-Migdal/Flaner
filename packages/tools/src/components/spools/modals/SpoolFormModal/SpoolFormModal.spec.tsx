import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SpoolFormModal } from "./SpoolFormModal";
import type { FilamentSpool } from "../../../../api/spools";
import type { FilamentTemplate } from "../../../../api/templates";

const addMutationMock = vi.fn();
const editMutationMock = vi.fn();

vi.mock("../../../../hooks", () => ({
  useToolsTranslations: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
  useAddSpoolMutation: (opts?: { onSuccess?: () => void }) => ({
    mutate: (vars: unknown) => {
      addMutationMock(vars);
      opts?.onSuccess?.();
    },
    isPending: false,
  }),
  useEditSpoolMutation: (opts?: { onSuccess?: () => void }) => ({
    mutate: (vars: unknown) => {
      editMutationMock(vars);
      opts?.onSuccess?.();
    },
    isPending: false,
  }),
}));

const mockTemplates: FilamentTemplate[] = [
  {
    createdAt: 1700000000000,
    id: "tpl-1",
    userId: "user-1",
    material: "PLA",
    type: "Basic",
    colorName: "Jade White",
    colorHex: "#ffffff",
    defaultWeight: 1000,
  },
];

const mockInitialSpool: FilamentSpool = {
  finishedAt: null,
  createdAt: 1700000000000,
  id: "spool-1",
  userId: "user-1",
  name: "Existing Spool",
  templateId: "tpl-1",
  material: "PLA",
  type: "Basic",
  colorName: "Jade White",
  colorHex: "#ffffff",
  initialWeight: 1000,
  currentWeight: 800,
  isFinished: false,
};

describe("SpoolFormModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders add spool modal heading when no initialData is passed", () => {
    render(
      <SpoolFormModal
        target={{ mode: "add" }}
        onClose={vi.fn()}
        templates={mockTemplates}
      />
    );

    expect(screen.getByRole("heading", { name: "spooler.spools.addSpool" })).toBeInTheDocument();
  });

  it("submits edited spool data when initialData is provided and form is submitted", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <SpoolFormModal
        target={{ mode: "edit", spool: mockInitialSpool }}
        onClose={onClose}
        templates={mockTemplates}
      />
    );

    expect(screen.getByRole("heading", { name: "spooler.spools.editSpool" })).toBeInTheDocument();

    const submitBtn = screen.getByRole("button", { name: "spooler.spools.editSpool" });
    await user.click(submitBtn);

    expect(editMutationMock).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
  });

  it("submits cloned spool data using add mutation when in clone mode", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <SpoolFormModal
        target={{ mode: "clone", prefill: { templateId: "tpl-1", name: "Existing Spool", initialWeight: 1000, currentWeight: 900 } }}
        onClose={onClose}
        templates={mockTemplates}
      />
    );

    const submitBtn = screen.getByRole("button", { name: "spooler.spools.addSpool" });
    await user.click(submitBtn);

    expect(addMutationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          initialWeight: 1000,
          currentWeight: 900,
        }),
      })
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("calls onClose when cancel button is clicked", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <SpoolFormModal
        target={{ mode: "add" }}
        onClose={onClose}
        templates={mockTemplates}
      />
    );

    const cancelBtn = screen.getByRole("button", { name: "spooler.common.cancel" });
    await user.click(cancelBtn);

    expect(onClose).toHaveBeenCalled();
  });

  it("syncs currentWeight when initialWeight is changed on a new spool", () => {
    render(
      <SpoolFormModal
        target={{ mode: "add" }}
        onClose={vi.fn()}
        templates={mockTemplates}
      />
    );

    const initialWeightInput = screen.getByLabelText("spooler.spools.initialWeight");
    const currentWeightInput = screen.getByLabelText("spooler.spools.currentWeight");

    fireEvent.change(initialWeightInput, { target: { value: "850" } });
    expect(currentWeightInput).toHaveValue(850);
  });

  it("auto-fills spool name and weights when choosing a template", async () => {
    const user = userEvent.setup();
    render(
      <SpoolFormModal
        target={{ mode: "add" }}
        onClose={vi.fn()}
        templates={mockTemplates}
      />
    );

    const selectControl = document.body.querySelector(".react-select__control");
    expect(selectControl).toBeTruthy();
    if (selectControl) {
      await user.click(selectControl);
      const option = await screen.findByText(/PLA Basic/i);
      await user.click(option);

      expect(screen.getByLabelText("spooler.spools.spoolName")).toHaveValue("PLA Basic Jade White");
    }
  });

  it("starts from the template the user came from, and still follows a change of the weight", () => {
    render(<SpoolFormModal target={{ mode: "add", template: mockTemplates[0] }} onClose={vi.fn()} templates={mockTemplates} />);

    expect(screen.getByLabelText("spooler.spools.spoolName")).toHaveValue("PLA Basic Jade White");
    expect(screen.getByLabelText("spooler.spools.currentWeight")).toHaveValue(1000);
    expect(screen.getByText("spooler.spools.fullSpool")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("spooler.spools.initialWeight"), { target: { value: "750" } });
    expect(screen.getByLabelText("spooler.spools.currentWeight")).toHaveValue(750);
  });

  it("saves the values of the template unchanged", async () => {
    render(<SpoolFormModal target={{ mode: "add", template: mockTemplates[0] }} onClose={vi.fn()} templates={mockTemplates} />);

    await userEvent.click(screen.getByRole("button", { name: "spooler.spools.addSpool" }));

    expect(addMutationMock).toHaveBeenCalledWith({
      data: { templateId: "tpl-1", name: "PLA Basic Jade White", initialWeight: 1000, currentWeight: 1000 },
      selectedTemplate: mockTemplates[0],
    });
  });

  it("asks for a weight when it is cleared", async () => {
    render(<SpoolFormModal target={{ mode: "add", template: mockTemplates[0] }} onClose={vi.fn()} templates={mockTemplates} />);

    fireEvent.change(screen.getByLabelText("spooler.spools.initialWeight"), { target: { value: "" } });
    await userEvent.click(screen.getByRole("button", { name: "spooler.spools.addSpool" }));

    expect(await screen.findByText("spooler.spools.validation.initialWeightPositive")).toBeInTheDocument();
    expect(addMutationMock).not.toHaveBeenCalled();
  });

  it("triggers focus timer in clone mode and cleanups timer", () => {
    vi.useFakeTimers();
    const { rerender, unmount } = render(
      <SpoolFormModal
        target={{ mode: "add" }}
        onClose={vi.fn()}
        templates={mockTemplates}
      />
    );

    rerender(
      <SpoolFormModal
        target={{ mode: "clone", prefill: { templateId: "tpl-1", name: "Existing Spool", initialWeight: 1000, currentWeight: 1000 } }}
        onClose={vi.fn()}
        templates={mockTemplates}
      />
    );

    act(() => {
      vi.advanceTimersByTime(150);
    });

    unmount();
    vi.useRealTimers();
  });

  it("calls onClose when modal is dismissed via Escape key", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <SpoolFormModal
        target={{ mode: "add" }}
        onClose={onClose}
        templates={mockTemplates}
      />
    );

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});
