import type { AppNotification, NotificationAnswer } from "@flaner/shared/api";
import { useUserMutation } from "@flaner/shared/hooks";
import type { UseMutationOptions } from "@tanstack/react-query";

export type AnswerNotificationVariables = { notification: AppNotification; answer: NotificationAnswer };

/**
 * Answers an invitation from its notification with the MFE's own write (`./notificationAnswers`), as the signed-in
 * user. Nothing to invalidate: the notifications and the MFE's invitation / friend lists are listener-backed.
 */
export const useAnswerNotificationMutation = (options?: UseMutationOptions<void, Error, AnswerNotificationVariables>) =>
  useUserMutation<void, AnswerNotificationVariables>(
    {
      mutationKey: ["answerNotification"],
      mutationFn: ({ notification, answer }, { uid, username, avatarUrl }) => answer(notification, { uid, username, avatarUrl }),
      meta: { errorMessageKey: "common:errors.answerNotification" },
    },
    options,
  );

export default useAnswerNotificationMutation;
