import { act, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockUser, createTestI18n, createTestQueryClient, renderWithProviders } from "@flaner/test-utils";
import en from "../../../public/locales/en/planning.json";
import * as splitsApi from "../../api/splits/endpoints";
import type { SplitGroup } from "../../api/splits/types";
import { splitKeys } from "../../hooks/api/queryKeys";
import { SplitGroupCheck } from "./SplitGroupCheck";

vi.mock("../../api/splits/endpoints", () => ({
  getHasSplitGroup: vi.fn(),
  subscribeToHasSplitGroup: vi.fn(() => vi.fn()),
  getUserSplitGroups: vi.fn(),
}));

const REASON = "Create a split group first";
const onReasonChange = vi.fn();
const renderCheck = () =>
  renderWithProviders(<SplitGroupCheck onReasonChange={onReasonChange} />, {
    i18nInstance: createTestI18n({ en: { planning: en } }),
    user: createMockUser({ uid: "me" }),
  });

describe("SplitGroupCheck", () => {
  beforeEach(() => vi.clearAllMocks());

  it("gives the reason without a split group, and takes it back once there is one", async () => {
    let onUpdate: ((has: boolean) => void) | undefined;
    vi.mocked(splitsApi.getHasSplitGroup).mockResolvedValue(false);
    vi.mocked(splitsApi.subscribeToHasSplitGroup).mockImplementation((_uid, callback) => {
      onUpdate = callback;
      return vi.fn();
    });
    renderCheck();
    expect(onReasonChange).not.toHaveBeenCalledWith(REASON);
    await waitFor(() => expect(onReasonChange).toHaveBeenLastCalledWith(REASON));

    act(() => onUpdate?.(true));
    await waitFor(() => expect(onReasonChange).toHaveBeenLastCalledWith(undefined));
    // The list itself is never read for the check
    expect(splitsApi.getUserSplitGroups).not.toHaveBeenCalled();
  });

  it.each([
    ["there is one", () => Promise.resolve(true)],
    ["that is not known offline", () => Promise.resolve(null)],
    ["the check fails", () => Promise.reject(new Error("unavailable"))],
  ])("gives no reason when %s", async (_, answer) => {
    vi.mocked(splitsApi.getHasSplitGroup).mockImplementation(answer);
    const { queryClient } = renderCheck();
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));

    expect(onReasonChange).not.toHaveBeenCalledWith(REASON);
  });

  it("reads nothing more when a split group is already loaded", async () => {
    vi.mocked(splitsApi.getHasSplitGroup).mockResolvedValue(true);
    const loaded: SplitGroup = {
      id: "trip",
      name: "Trip",
      description: "",
      defaultCurrency: "PLN",
      lastUsedCurrency: "PLN",
      createdBy: "me",
      participants: ["me"],
      formerParticipants: [],
      balances: {},
      pairBalances: {},
      totalSpent: {},
      expensesCount: 0,
      settlementsCount: 0,
      status: "active",
      createdAt: 1,
      updatedAt: 1,
    };
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(splitKeys.userGroups("me"), [loaded]);
    renderWithProviders(<SplitGroupCheck onReasonChange={onReasonChange} />, { queryClient, user: createMockUser({ uid: "me" }) });

    await waitFor(() => expect(onReasonChange).toHaveBeenLastCalledWith(undefined));
    expect(splitsApi.getHasSplitGroup).not.toHaveBeenCalled();
    expect(splitsApi.subscribeToHasSplitGroup).not.toHaveBeenCalled();
  });
});
