import { waitFor } from "@testing-library/react";
import { createMockUser, renderHookWithProviders } from "@flaner/test-utils";
import * as participantsApi from "../../../../api/participants";
import { useGetParticipantCandidatesQuery } from "./useGetParticipantCandidatesQuery";

vi.mock("../../../../api/participants", () => ({ getParticipantCandidates: vi.fn() }));

describe("useGetParticipantCandidatesQuery", () => {
  it("fetches the signed-in user's candidates only while enabled", async () => {
    const candidates = { friends: [], groups: [] };
    vi.mocked(participantsApi.getParticipantCandidates).mockResolvedValue(candidates);
    const user = createMockUser({ uid: "user-1" });

    const { result, rerender } = renderHookWithProviders(
      ({ enabled }: { enabled: boolean }) => useGetParticipantCandidatesQuery(enabled),
      { user, initialProps: { enabled: false } },
    );
    expect(participantsApi.getParticipantCandidates).not.toHaveBeenCalled();

    rerender({ enabled: true });

    await waitFor(() => expect(result.current.data).toEqual(candidates));
    expect(participantsApi.getParticipantCandidates).toHaveBeenCalledWith("user-1");
  });
});
