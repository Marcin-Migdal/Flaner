import type { AppNotification, NotificationType } from "@flaner/shared/api";
import { useAuth } from "@flaner/shared/context";
import { toast } from "@flaner/shared/utils";
import { InvitationActions } from "@flaner/ui-components";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNotificationAnswers } from "../../../hooks/useNotificationAnswers";
import { useOpenNotification } from "../../../hooks/useOpenNotification";
import { NotificationContent } from "../NotificationContent";
import { notificationCardStyles as styles } from "./NotificationCard.styles";

/** Invitations whose terms are read before accepting: "Check" opens them instead of ✓. */
const REVIEW_FIRST: NotificationType[] = ["budget_invitation"];

type NotificationCardProps = {
  notification: AppNotification;
  onRead: (id: string) => void;
  onClosePopover: () => void;
};

/**
 * One notification in the list (an `InvitationList` row). The text opens its target; an unread invitation is
 * answered in place with ✕ / ✓ (answering removes the notification), a Budget one is checked first.
 */
export function NotificationCard({ notification, onRead, onClosePopover }: NotificationCardProps) {
  const { t } = useTranslation("common");
  const { user } = useAuth();
  const openNotification = useOpenNotification();
  const answer = useNotificationAnswers()[notification.type];
  const [busy, setBusy] = useState<"accept" | "decline">();

  const open = () => {
    if (!notification.read) onRead(notification.id);
    onClosePopover();
    void openNotification(notification);
  };

  const respond = async (choice: "accept" | "decline") => {
    if (!answer || !user) return;
    setBusy(choice);
    try {
      await answer[choice](notification, { uid: user.uid, username: user.username, avatarUrl: user.avatarUrl });
    } catch (error) {
      reportError(error);
      toast.failure(t("notifications.answerFailed"));
    } finally {
      setBusy(undefined);
    }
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
          onAccept={() => respond("accept")}
          onDecline={() => respond("decline")}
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
