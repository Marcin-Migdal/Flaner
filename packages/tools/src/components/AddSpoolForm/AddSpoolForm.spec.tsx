import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, createTestQueryClient, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/tools.json";
import * as spoolsApi from "../../api/spools/endpoints";
import * as templatesApi from "../../api/templates/endpoints";
import type { FilamentTemplate } from "../../api/templates";
import { AddSpoolForm } from "./AddSpoolForm";

vi.mock("../../api/spools/endpoints", () => ({ addSpool: vi.fn() }));
vi.mock("../../api/templates/endpoints", () => ({ fetchTemplates: vi.fn() }));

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
const renderForm = (queryClient = createTestQueryClient()) =>
  renderWithProviders(<AddSpoolForm open onOpenChange={onOpenChange} />, {
    i18nInstance: createTestI18n({ en: { tools: en } }),
    user: createMockUser({ uid: "me" }),
    queryClient,
  });

const pickTemplate = async (user: ReturnType<typeof userEvent.setup>) => {
  (await screen.findByLabelText("Template")).focus();
  await user.keyboard("{ArrowDown}");
  await user.click(screen.getByRole("option", { name: /Matte/ }));
};

describe("AddSpoolForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(templatesApi.fetchTemplates).mockResolvedValue([template]);
  });
  afterEach(() => onlineManager.setOnline(true));

  it("adds a spool from a template and asks to be closed", async () => {
    const user = userEvent.setup();
    renderForm();
    await pickTemplate(user);
    expect(screen.getByLabelText("Name")).toHaveValue("PLA Matte Charcoal");
    await user.click(screen.getByRole("button", { name: "Add Spool" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(spoolsApi.addSpool).toHaveBeenCalledWith(
      "me",
      { templateId: "matte", name: "PLA Matte Charcoal", initialWeight: 1000, currentWeight: 1000 },
      template,
    );
  });

  it("starts empty at every opening", async () => {
    const user = userEvent.setup();
    const { rerender } = renderForm();
    await pickTemplate(user);

    rerender(<AddSpoolForm open={false} onOpenChange={onOpenChange} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    rerender(<AddSpoolForm open onOpenChange={onOpenChange} />);
    expect(await screen.findByLabelText("Name")).toHaveValue("");
  });

  it("without a template explains what is missing and leads to the Spooler", async () => {
    vi.mocked(templatesApi.fetchTemplates).mockResolvedValue([]);
    renderForm();

    expect(await screen.findByText("Add a template first")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the Spooler" })).toHaveAttribute("href", "/tools/spooler");
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
  });

  it("does not repeat an old empty answer while it asks again", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["spooler", "templates", "me"], []);
    renderForm(queryClient);

    expect(screen.queryByText("Add a template first")).not.toBeInTheDocument();
    expect(await screen.findByLabelText("Name")).toBeInTheDocument();
  });

  it("offline, does not claim that there are no templates", async () => {
    onlineManager.setOnline(false);
    renderForm();
    expect(await screen.findByText("Not available offline")).toBeInTheDocument();
  });
});
