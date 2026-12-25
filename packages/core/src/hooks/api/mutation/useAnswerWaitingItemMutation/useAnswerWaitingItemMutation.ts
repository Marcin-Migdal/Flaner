import { useUserMutation } from "@flaner/shared/hooks";
import type { WaitingItem } from "@flaner/shared/types";

type AnswerWaitingItemVariables = {
  action: Extract<WaitingItem["action"], { type: "answer" }>;
  answer: "accept" | "decline";
};

/**
 * Answers a waiting item with its app's own write, as the signed-in user. Nothing to invalidate: the apps' items and
 * the notifications are listener-backed.
 */
export const useAnswerWaitingItemMutation = () =>
  useUserMutation<void, AnswerWaitingItemVariables>({
    mutationKey: ["answerWaitingItem"],
    mutationFn: ({ action, answer }, { uid, username, avatarUrl }) => action[answer]({ uid, username, avatarUrl }),
    meta: { errorMessageKey: "common:errors.answerNotification" },
  });
