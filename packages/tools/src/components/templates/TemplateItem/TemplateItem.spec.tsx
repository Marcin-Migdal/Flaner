import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TemplateItem } from "./TemplateItem";
import type { FilamentTemplate } from "../../../api/templates";

vi.mock("../../../hooks", () => ({
  useToolsTranslations: () => ({
    t: (key: string, opt?: Record<string, unknown>) => (opt?.count === undefined ? key : `${key}:${opt.count}`),
    i18n: { language: "en" },
  }),
}));

const mockTemplate: FilamentTemplate = {
  createdAt: 1700000000000,
  id: "tpl-1",
  userId: "user-1",
  material: "PLA",
  type: "Basic",
  colorName: "Bambu Green",
  colorHex: "#00ae42",
  defaultWeight: 1000,
};

describe("TemplateItem", () => {
  it("renders template info correctly", () => {
    render(
      <TemplateItem
        template={mockTemplate}
        spoolCount={2}
        onAddSpool={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.getByText("PLA Basic")).toBeInTheDocument();
    expect(screen.getByText(/Bambu Green · 1000 g/)).toHaveTextContent("Bambu Green · 1000 g · spooler.templates.spoolCount:2");
  });

  it("adds a spool from the template", async () => {
    const onAddSpool = vi.fn();
    render(<TemplateItem template={mockTemplate} spoolCount={0} onAddSpool={onAddSpool} onEdit={vi.fn()} onDelete={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: "spooler.spools.addSpool: PLA Basic · Bambu Green" }));

    expect(onAddSpool).toHaveBeenCalledTimes(1);
  });

  it("renders color preview swatch with matching color hex", () => {
    const { container } = render(
      <TemplateItem
        template={mockTemplate}
        spoolCount={2}
        onAddSpool={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    const swatch = container.querySelector('div[style*="background-color: rgb(0, 174, 66)"]');
    expect(swatch).not.toBeNull();
  });

  it("keeps the stored hex of a custom colour, white included", () => {
    // "CustomColor" is not a PLA / Basic catalog colour, so #ffffff is a real white, not "missing"
    const { container } = render(
      <TemplateItem
        template={{ ...mockTemplate, colorName: "CustomColor", colorHex: "#ffffff" }}
        spoolCount={2}
        onAddSpool={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(container.querySelector('div[style*="background-color: rgb(255, 255, 255)"]')).not.toBeNull();
  });

  it("uses the catalog hex for a catalog colour", () => {
    const { container } = render(
      <TemplateItem
        template={{ ...mockTemplate, colorName: "Red", colorHex: "#ffffff" }}
        spoolCount={2}
        onAddSpool={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    // PLA / Basic / Red is #d32f2f in the catalog
    expect(container.querySelector('div[style*="background-color: rgb(211, 47, 47)"]')).not.toBeNull();
  });
});
