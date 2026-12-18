import type { AppNotification } from "@flaner/shared/api";
import { toast } from "@flaner/shared/utils";
import { useState } from "react";
import { NotificationToast } from "../../components/notifications/NotificationToast";
import { useNotifications } from "../useNotifications";
import { useOpenNotification } from "../useOpenNotification";

const TOAST_DURATION_MS = 8000;
// More at once (e.g. after reconnecting) would flood the screen; the rest wait in the list
const MAX_TOASTS = 3;

/**
 * The signed-in user's notifications for the whole shell, held once (one listener, one set of toasts) so every
 * trigger (the menu item, the phone sheet) shares them. New ones pop up as toasts while the list is closed.
 */
export const useNotificationCenter = () => {
  const openNotification = useOpenNotification();
  const [open, setOpen] = useState(false);

  const showToasts = (added: AppNotification[]) => {
    // The open list already shows them
    if (open) return;

    added.slice(0, MAX_TOASTS).forEach((notification) => {
      toast.custom(
        (toastId) => (
          <NotificationToast
            notification={notification}
            onOpen={() => {
              markAsRead(notification.id);
              toast.dismiss(toastId);
              void openNotification(notification);
            }}
            onClose={() => toast.dismiss(toastId)}
          />
        ),
        { id: notification.id, duration: TOAST_DURATION_MS },
      );
    });
  };

  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications({ onNew: showToasts });

  return {
    open,
    setOpen,
    unread: notifications.filter((notification) => !notification.read),
    unreadCount,
    markAsRead,
    markAllAsRead,
  };
};

export type NotificationCenter = ReturnType<typeof useNotificationCenter>;
