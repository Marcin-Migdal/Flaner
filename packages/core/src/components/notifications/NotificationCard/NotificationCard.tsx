import type { AppNotification, NotificationType } from "@flaner/shared/api";
import { InvitationActions } from "@flaner/ui-components";
import { useTranslation } from "react-i18next";
import { useAnswerNotificationMutation } from "../../../hooks/api/mutation";
import { useNotificationAnswers } from "../../../hooks/useNotificationAnswers";
import { useOpenNotification } from "../../../hooks/useOpenNotification";
import { NotificationContent } from "../NotificationContent";
import { notificationCardStyles as styles } from "./NotificationCard.styles";

/** Invitations whose terms are read before accepting: "Check" opens them instead of ✓. */
const REVIEW_FIRST: NotificationType[] = ["budget_invitation"];

type NotificationCardProps = {
  notification: AppNotification;
  onRead: (id: string) => void;
  /** Closes the list (popover or sheet) when the notification opens its target. */
  onClose: () => void;
};

/**
 * One notification in the list (an `InvitationList` row). The text opens its target; an unread invitation is
 * answered in place with ✕ / ✓ (answering removes the notification), a Budget one is checked first.
 */
export function NotificationCard({ notification, onRead, onClose }: NotificationCardProps) {
  const { t } = useTranslation("common");
  const openNotification = useOpenNotification();
  const answer = useNotificationAnswers()[notification.type];
  // Answering removes the notification (the listener drops the row); a failure shows the global error toast
  const { mutate, isPending, variables } = useAnswerNotificationMutation();
  const busy = isPending ? (variables?.answer === answer?.accept ? "accept" : "decline") : undefined;

  const open = () => {
    if (!notification.read) onRead(notification.id);
    onClose();
    void openNotification(notification);
  };

  // What the buttons name: the group for a group invitation, otherwise the sender
  const subject = notification.groupName || notification.senderUsername;

  const renderTrailing = () => {
    if (notification.read) return null;
    if (answer) {
      return (
        <InvitationActions
          kind="respond"
          name={subject}
          busy={busy}
          onAccept={() => mutate({ notification, answer: answer.accept })}
          onDecline={() => mutate({ notification, answer: answer.decline })}
        />
      );
    }
    if (REVIEW_FIRST.includes(notification.type)) {
      return <InvitationActions kind="review" name={subject} onReview={open} />;
    }
    return (
      <span className={styles.unread}>
        <span className="sr-only">{t("notifications.unread")}</span>
      </span>
    );
  };

  return (
    <li className={styles.row}>
      <button type="button" onClick={open} className={styles.open}>
        <NotificationContent notification={notification} />
      </button>
      {renderTrailing()}
    </li>
  );
}
