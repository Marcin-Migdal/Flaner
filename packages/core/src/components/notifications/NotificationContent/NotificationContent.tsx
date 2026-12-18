import type { AppNotification, NotificationType } from "@flaner/shared/api";
import { Avatar, OverflowTooltip } from "@flaner/ui-components";
import { format, formatDistanceToNowStrict, isToday } from "date-fns";
import { enUS, pl } from "date-fns/locale";
import {
  Bell,
  CalendarDays,
  Crown,
  HandCoins,
  LogOut,
  PiggyBank,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
  Users,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { notificationContentStyles as styles } from "./NotificationContent.styles";

/** The small badge on the avatar: what the notification is about. */
const ICONS: Record<NotificationType, ReactNode> = {
  friend_request: <UserPlus />,
  friend_request_accepted: <UserCheck />,
  friend_request_rejected: <UserX />,
  group_invitation: <Users />,
  group_invitation_accepted: <Users />,
  group_invitation_rejected: <Users />,
  group_request_accepted: <Users />,
  group_request_rejected: <Users />,
  group_ownership_transferred: <Crown />,
  group_deleted: <Trash2 />,
  event_invitation: <CalendarDays />,
  event_reopened: <CalendarDays />,
  split_group_invitation: <Wallet />,
  split_settlement_pending: <HandCoins />,
  budget_invitation: <PiggyBank />,
  budget_invitation_accepted: <PiggyBank />,
  budget_invitation_rejected: <PiggyBank />,
  budget_member_left: <LogOut />,
  budget_member_removed: <UserMinus />,
  budget_ownership_transferred: <Crown />,
  budget_account_deleted: <Trash2 />,
};

/** Locale key of each type's text: present tense, after the sender's name; `<b>` wraps the group / event name. */
const TEXT_KEYS: Record<NotificationType, string> = {
  friend_request: "notifications.friendRequest",
  friend_request_accepted: "notifications.friendAccepted",
  friend_request_rejected: "notifications.friendRejected",
  group_invitation: "notifications.groupInvitation",
  group_invitation_accepted: "notifications.groupInvitationAccepted",
  group_invitation_rejected: "notifications.groupInvitationRejected",
  group_request_accepted: "notifications.groupRequestAccepted",
  group_request_rejected: "notifications.groupRequestRejected",
  group_ownership_transferred: "notifications.groupOwnershipTransferred",
  group_deleted: "notifications.groupDeleted",
  event_invitation: "notifications.eventInvitation",
  event_reopened: "notifications.eventReopened",
  split_group_invitation: "notifications.splitGroupInvitation",
  split_settlement_pending: "notifications.splitSettlementPending",
  budget_invitation: "notifications.budgetInvitation",
  budget_invitation_accepted: "notifications.budgetInvitationAccepted",
  budget_invitation_rejected: "notifications.budgetInvitationRejected",
  budget_member_left: "notifications.budgetMemberLeft",
  budget_member_removed: "notifications.budgetMemberRemoved",
  budget_ownership_transferred: "notifications.budgetOwnershipTransferred",
  budget_account_deleted: "notifications.budgetAccountDeleted",
};

/** A name inside the text: bold, clipped at the line's width with the full name in a tooltip. */
function Name({ children }: { children?: ReactNode }) {
  return (
    <OverflowTooltip content={children}>
      <span className={styles.name}>{children}</span>
    </OverflowTooltip>
  );
}

type NotificationContentProps = {
  notification: AppNotification;
};

/** Avatar with the type badge, sender + text and time: shared by the notifications list and the toast. */
export function NotificationContent({ notification }: NotificationContentProps) {
  const { t, i18n } = useTranslation("common");
  const locale = i18n.language.startsWith("pl") ? pl : enUS;
  const { type, senderUsername, groupName, eventName, splitGroupName, createdAt } = notification;

  // Today: how long ago; earlier: the date
  const time = isToday(createdAt)
    ? formatDistanceToNowStrict(createdAt, { addSuffix: true, locale })
    : format(createdAt, "P", { locale });

  return (
    <>
      <span className={styles.leading}>
        <Avatar className={styles.avatar} name={senderUsername ?? ""} src={notification.senderAvatarUrl} alt="" />
        <span className={styles.badge} aria-hidden="true">
          {ICONS[type] ?? <Bell />}
        </span>
      </span>

      <span className={styles.body}>
        <span className={styles.text}>
          {senderUsername && (
            <>
              <Name>{senderUsername}</Name>{" "}
            </>
          )}
          <Trans
            t={t}
            i18nKey={TEXT_KEYS[type] ?? "notifications.system"}
            values={{ groupName, eventName, splitGroupName }}
            components={{ b: <Name /> }}
          />
        </span>
        <span className={styles.time}>{time}</span>
      </span>
    </>
  );
}
