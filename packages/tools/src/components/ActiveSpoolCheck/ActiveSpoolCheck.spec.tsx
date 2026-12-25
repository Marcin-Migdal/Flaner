import { waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/tools.json";
import * as spoolsApi from "../../api/spools/endpoints";
import { ActiveSpoolCheck } from "./ActiveSpoolCheck";

vi.mock("../../api/spools/endpoints", () => ({ fetchHasActiveSpool: vi.fn() }));

const REASON = "Add a spool first";
const onReasonChange = vi.fn();
const renderCheck = () =>
  renderWithProviders(<ActiveSpoolCheck onReasonChange={onReasonChange} />, {
    i18nInstance: createTestI18n({ en: { tools: en } }),
    user: createMockUser({ uid: "me" }),
  });

describe("ActiveSpoolCheck", () => {
  beforeEach(() => vi.clearAllMocks());

  it("gives the reason without an unfinished spool, and takes it back once one is added", async () => {
    vi.mocked(spoolsApi.fetchHasActiveSpool).mockResolvedValue(false);
    const { queryClient } = renderCheck();
    expect(onReasonChange).not.toHaveBeenCalledWith(REASON);
    await waitFor(() => expect(onReasonChange).toHaveBeenLastCalledWith(REASON));

    vi.mocked(spoolsApi.fetchHasActiveSpool).mockResolvedValue(true);
    // What every spool write does
    await queryClient.invalidateQueries({ queryKey: ["spooler", "spools", "me"] });
    await waitFor(() => expect(onReasonChange).toHaveBeenLastCalledWith(undefined));
  });

  it("gives the reason once a print has emptied the last spool", async () => {
    vi.mocked(spoolsApi.fetchHasActiveSpool).mockResolvedValue(true);
    const { queryClient } = renderCheck();
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(onReasonChange).not.toHaveBeenCalledWith(REASON);

    vi.mocked(spoolsApi.fetchHasActiveSpool).mockResolvedValue(false);
    await queryClient.invalidateQueries({ queryKey: ["spooler", "spools", "me"] });
    await waitFor(() => expect(onReasonChange).toHaveBeenLastCalledWith(REASON));
  });

  it.each([
    ["that is not known offline", () => Promise.resolve(null)],
    ["the check fails", () => Promise.reject(new Error("unavailable"))],
  ])("gives no reason when %s", async (_, answer) => {
    vi.mocked(spoolsApi.fetchHasActiveSpool).mockImplementation(answer);
    const { queryClient } = renderCheck();
    await waitFor(() => expect(spoolsApi.fetchHasActiveSpool).toHaveBeenCalled());
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));

    expect(onReasonChange).not.toHaveBeenCalledWith(REASON);
  });
});
