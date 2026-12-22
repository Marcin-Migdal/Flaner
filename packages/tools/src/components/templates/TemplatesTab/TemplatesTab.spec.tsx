import React from "react";
import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { FilamentSpool } from "../../../api/spools";
import userEvent from "@testing-library/user-event";
import { TemplatesTab } from "./TemplatesTab";
import type { FilamentTemplate } from "../../../api/templates";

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

vi.mock("../modals/DeleteTemplateModal", () => ({
  DeleteTemplateModal: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) =>
    isOpen ? (
      <div role="dialog">
        <h2>Delete Modal</h2>
        <button onClick={onClose}>Close Delete Modal</button>
      </div>
    ) : null,
}));

vi.mock("../../../hooks", () => ({
  useToolsTranslations: () => ({
    t: (key: string, opt?: Record<string, unknown>) => (opt?.count === undefined ? key : `${key}:${opt.count}`),
    i18n: { language: "en" },
  }),
}));


const spool = (id: string, templateId: string | null): FilamentSpool => ({
  id,
  userId: "user-1",
  templateId,
  name: id,
  initialWeight: 1000,
  currentWeight: 500,
  isFinished: false,
  finishedAt: null,
  createdAt: 1700000000000,
  material: "PLA",
  type: "Basic",
  colorName: "Jade White",
  colorHex: "#ffffff",
});

const actions = { onAddSpool: vi.fn(), onAddTemplate: vi.fn(), onEditTemplate: vi.fn() };

const openMenu = () => userEvent.click(screen.getByRole("button", { name: "spooler.common.moreOptions" }));

describe("TemplatesTab", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists the templates with how many spools each has", () => {
    render(<TemplatesTab templates={mockTemplates} spools={[spool("a", "tmpl-1"), spool("b", null)]} {...actions} />);

    expect(screen.getByRole("heading", { name: "spooler.tabs.templates · 1" })).toBeInTheDocument();
    expect(screen.getByText("PLA Basic")).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("Jade White · 1000 g · spooler.templates.spoolCount:1");
  });

  it("starts with adding a template when there is none", async () => {
    render(<TemplatesTab templates={[]} spools={[]} {...actions} />);

    expect(screen.getByRole("heading", { name: "spooler.start.title" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "spooler.templates.addTemplate" }));

    expect(actions.onAddTemplate).toHaveBeenCalledTimes(1);
  });

  it("adds a spool from a template and edits a template", async () => {
    render(<TemplatesTab templates={mockTemplates} spools={[]} {...actions} />);

    await userEvent.click(screen.getByRole("button", { name: /^spooler\.spools\.addSpool/ }));
    expect(actions.onAddSpool).toHaveBeenCalledWith(mockTemplates[0]);

    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: "spooler.templates.editTemplate" }));
    expect(actions.onEditTemplate).toHaveBeenCalledWith(mockTemplates[0]);
  });

  it("opens the delete dialog from the menu and closes it", async () => {
    render(<TemplatesTab templates={mockTemplates} spools={[]} {...actions} />);

    await openMenu();
    await userEvent.click(await screen.findByRole("menuitem", { name: "spooler.templates.deleteTemplate" }));
    expect(screen.getByText("Delete Modal")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Close Delete Modal" }));
    expect(screen.queryByText("Delete Modal")).not.toBeInTheDocument();
  });
});
