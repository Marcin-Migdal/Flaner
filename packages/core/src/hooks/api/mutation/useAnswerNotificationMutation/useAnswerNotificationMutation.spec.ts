import { act, waitFor } from "@testing-library/react";
import { createMockNotification, createMockUser, renderHookWithProviders } from "@flaner/test-utils";
import { useAnswerNotificationMutation } from "./useAnswerNotificationMutation";

describe("useAnswerNotificationMutation", () => {
  it("answers as the signed-in user", async () => {
    const answer = vi.fn().mockResolvedValue(undefined);
    const notification = createMockNotification();
    const user = createMockUser({ uid: "me", username: "marta", avatarUrl: "a.png" });
    const { result } = renderHookWithProviders(() => useAnswerNotificationMutation(), { user });

    await act(() => result.current.mutateAsync({ notification, answer }));

    expect(answer).toHaveBeenCalledWith(notification, { uid: "me", username: "marta", avatarUrl: "a.png" });
  });

  it("refuses to answer signed out", async () => {
    const answer = vi.fn();
    const { result } = renderHookWithProviders(() => useAnswerNotificationMutation(), { user: null });

    act(() => result.current.mutate({ notification: createMockNotification(), answer }));

    await waitFor(() => expect(result.current.error?.message).toBe("errors.userNotAuthenticated"));
    expect(answer).not.toHaveBeenCalled();
  });
});
