import { waitFor } from "@testing-library/react";
import { createMockUser, renderHookWithProviders } from "@flaner/test-utils";
import * as participantsApi from "../../../../api/participants";
import { useGetParticipantCandidatesQuery } from "./useGetParticipantCandidatesQuery";

vi.mock("../../../../api/participants", () => ({ getParticipantCandidates: vi.fn() }));

describe("useGetParticipantCandidatesQuery", () => {
  beforeEach(() => vi.clearAllMocks());

  it("fetches the signed-in user's candidates", async () => {
    const candidates = { friends: [], groups: [] };
    vi.mocked(participantsApi.getParticipantCandidates).mockResolvedValue(candidates);

    const { result } = renderHookWithProviders(() => useGetParticipantCandidatesQuery(), {
      user: createMockUser({ uid: "user-1" }),
    });

    await waitFor(() => expect(result.current.data).toEqual(candidates));
    expect(participantsApi.getParticipantCandidates).toHaveBeenCalledWith("user-1");
  });

  it("does not fetch without a signed-in user", () => {
    renderHookWithProviders(() => useGetParticipantCandidatesQuery(), { user: null });

    expect(participantsApi.getParticipantCandidates).not.toHaveBeenCalled();
  });
});
