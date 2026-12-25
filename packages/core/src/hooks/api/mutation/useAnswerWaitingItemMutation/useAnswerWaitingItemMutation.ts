import { useUserMutation } from "@flaner/shared/hooks";
import type { WaitingItem } from "@flaner/shared/types";
import { useMutationState } from "@tanstack/react-query";

export type AnswerAction = Extract<WaitingItem["action"], { type: "answer" }>;
type Answer = "accept" | "decline";

/**
 * Answers a waiting item with its app's own write, as the signed-in user. Nothing to invalidate: the apps' items and
 * the notifications are listener-backed.
 *
 * `answering` is shared by all rows of the item, in the widget and in the full list, so while it is being answered in
 * one place it cannot be answered in the other.
 */
export const useAnswerWaitingItemMutation = (itemId: string, action: AnswerAction) => {
  const mutationKey = ["answerWaitingItem", itemId];
  const { mutate } = useUserMutation<void, Answer>(
    {
      mutationKey: ["answerWaitingItem"],
      mutationFn: (answer, { uid, username, avatarUrl }) => action[answer]({ uid, username, avatarUrl }),
      meta: { errorMessageKey: "common:errors.answerNotification" },
    },
    { mutationKey },
  );
  const [answering] = useMutationState<Answer>({
    filters: { mutationKey, exact: true, status: "pending" },
    select: ({ state }) => (state.variables === "accept" ? "accept" : "decline"),
  });

  return { answer: mutate, answering };
};
