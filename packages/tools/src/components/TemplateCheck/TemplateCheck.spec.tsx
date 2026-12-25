import { waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/tools.json";
import * as templatesApi from "../../api/templates/endpoints";
import { TemplateCheck } from "./TemplateCheck";

vi.mock("../../api/templates/endpoints", () => ({ fetchHasTemplate: vi.fn() }));

const REASON = "Add a template first";
const onReasonChange = vi.fn();
const renderCheck = () =>
  renderWithProviders(<TemplateCheck onReasonChange={onReasonChange} />, {
    i18nInstance: createTestI18n({ en: { tools: en } }),
    user: createMockUser({ uid: "me" }),
  });

describe("TemplateCheck", () => {
  beforeEach(() => vi.clearAllMocks());

  it("gives the reason without a template, and takes it back once one is added", async () => {
    vi.mocked(templatesApi.fetchHasTemplate).mockResolvedValue(false);
    const { queryClient } = renderCheck();
    await waitFor(() => expect(onReasonChange).toHaveBeenLastCalledWith(REASON));

    vi.mocked(templatesApi.fetchHasTemplate).mockResolvedValue(true);
    // What every template write does
    await queryClient.invalidateQueries({ queryKey: ["spooler", "templates", "me"] });
    await waitFor(() => expect(onReasonChange).toHaveBeenLastCalledWith(undefined));
  });

  it.each([
    ["that is not known offline", () => Promise.resolve(null)],
    ["the check fails", () => Promise.reject(new Error("unavailable"))],
  ])("gives no reason when %s", async (_, answer) => {
    vi.mocked(templatesApi.fetchHasTemplate).mockImplementation(answer);
    const { queryClient } = renderCheck();
    await waitFor(() => expect(templatesApi.fetchHasTemplate).toHaveBeenCalled());
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));

    expect(onReasonChange).not.toHaveBeenCalledWith(REASON);
  });
});
