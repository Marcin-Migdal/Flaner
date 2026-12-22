import { act, waitFor } from "@testing-library/react";
import { createMockUser, renderHookWithProviders } from "@flaner/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as eventsApi from "../../../../api/events";
import { useLeaveEventMutation } from "./useLeaveEventMutation";

vi.mock("../../../../api/events", () => ({
  leaveSchedulerEvent: vi.fn(),
}));

describe("useLeaveEventMutation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("takes the signed-in user out of the event", async () => {
    vi.mocked(eventsApi.leaveSchedulerEvent).mockResolvedValueOnce(undefined);
    const { result } = renderHookWithProviders(() => useLeaveEventMutation(), { user: createMockUser({ uid: "user-123" }) });

    act(() => {
      result.current.mutate("evt-1");
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(eventsApi.leaveSchedulerEvent).toHaveBeenCalledWith("evt-1", "user-123");
  });

  it("fails when nobody is signed in", async () => {
    const { result } = renderHookWithProviders(() => useLeaveEventMutation(), { user: null });

    act(() => {
      result.current.mutate("evt-1");
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(eventsApi.leaveSchedulerEvent).not.toHaveBeenCalled();
  });
});
