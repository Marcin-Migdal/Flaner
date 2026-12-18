import type { AppNotification } from "@flaner/shared/api";
import {
  Button,
  EmptyState,
  InvitationList,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@flaner/ui-components";
import { isToday } from "date-fns";
import { BellOff, CheckCheck, Inbox, Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useReadNotifications } from "../../../hooks";
import type { NotificationCenter } from "../../../hooks/useNotificationCenter";
import { NotificationCard } from "../NotificationCard";
import { notificationsPanelStyles as styles } from "./NotificationsPanel.styles";

type NotificationsPanelProps = {
  center: NotificationCenter;
};

/** Tabs "New · N" / "Read", "mark all as read", and the notifications grouped into Today / Earlier. */
export function NotificationsPanel({ center }: NotificationsPanelProps) {
  const { t } = useTranslation("common");
  const { unread, unreadCount, markAsRead, markAllAsRead, setOpen } = center;
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading } = useReadNotifications();
  const read = data?.pages.flatMap((page) => page.notifications) ?? [];

  const renderGroups = (notifications: AppNotification[]) => {
    const today = notifications.filter((notification) => isToday(notification.createdAt));
    const earlier = notifications.filter((notification) => !isToday(notification.createdAt));
    return [
      { key: "today", label: t("notifications.today"), items: today },
      { key: "earlier", label: t("notifications.earlier"), items: earlier },
    ].map(({ key, label, items }) => (
      <InvitationList key={key} label={label} count={items.length}>
        {items.map((notification) => (
          <NotificationCard
            key={notification.id}
            notification={notification}
            onRead={markAsRead}
            onClosePopover={() => setOpen(false)}
          />
        ))}
      </InvitationList>
    ));
  };

  const empty = (icon: ReactNode, title: string, description: string) => (
    <EmptyState icon={icon} title={title} description={description} className={styles.empty} />
  );

  return (
    <Tabs defaultValue="new" className={styles.root}>
      <div className={styles.toolbar}>
        <TabsList className={styles.tabs}>
          <TabsTrigger value="new">
            {unreadCount > 0 ? t("notifications.tabs.newCount", { count: unreadCount }) : t("notifications.tabs.new")}
          </TabsTrigger>
          <TabsTrigger value="read">{t("notifications.tabs.read")}</TabsTrigger>
        </TabsList>

        {unreadCount > 0 && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={t("notifications.markAllRead")} onClick={() => markAllAsRead()}>
                  <CheckCheck aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("notifications.markAllRead")}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>

      <TabsContent value="new" className={styles.content}>
        {unread.length === 0
          ? empty(<BellOff />, t("notifications.empty.title"), t("notifications.empty.subtitle"))
          : renderGroups(unread)}
      </TabsContent>

      <TabsContent value="read" className={styles.content}>
        {isLoading ? (
          <Loader2 role="status" className={styles.loader} aria-label={t("notifications.loading")} />
        ) : read.length === 0 ? (
          empty(<Inbox />, t("notifications.readPlaceholder.title"), t("notifications.readPlaceholder.subtitle"))
        ) : (
          <>
            {renderGroups(read)}
            {hasNextPage && (
              <Button variant="outline" className="w-full" onClick={() => fetchNextPage()} isBusy={isFetchingNextPage}>
                {t("notifications.loadMore")}
              </Button>
            )}
          </>
        )}
      </TabsContent>
    </Tabs>
  );
}
