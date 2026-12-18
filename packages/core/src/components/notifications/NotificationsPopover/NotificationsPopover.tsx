import { Badge, Popover, PopoverContent, PopoverTrigger, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@flaner/ui-components";
import { Bell } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { NotificationCenter } from "../../../hooks/useNotificationCenter";
import { NotificationsPanel } from "../NotificationsPanel";
import { notificationsPopoverStyles as styles } from "./NotificationsPopover.styles";

type NotificationsPopoverProps = {
  center: NotificationCenter;
};

/**
 * The notifications item of the menu footer. Desktop: the list opens in a popover next to the menu. Phone: the menu
 * closes and the list opens as a bottom sheet (`NotificationsSheet`, held by the shell outside the menu).
 */
export function NotificationsPopover({ center }: NotificationsPopoverProps) {
  const { isMobile, setOpenMobile } = useSidebar();
  const { t } = useTranslation("common");
  const { open, setOpen, unreadCount } = center;

  const openSheet = () => {
    setOpenMobile(false);
    setOpen(true);
  };

  const trigger = (
    <SidebarMenuButton tooltip={t("nav.notifications")} onClick={isMobile ? openSheet : undefined}>
      {/* The dot stands for the count while the menu is folded to icons */}
      <span className={styles.icon}>
        <Bell className="size-4 shrink-0" />
        {unreadCount > 0 && <span className={styles.dot} />}
      </span>
      <span>{t("nav.notifications")}</span>
      {unreadCount > 0 && (
        <Badge variant="solid" shape="count" className="ml-auto">
          {unreadCount > 99 ? "99+" : unreadCount}
        </Badge>
      )}
    </SidebarMenuButton>
  );

  if (isMobile) return <SidebarMenuItem>{trigger}</SidebarMenuItem>;

  return (
    <SidebarMenuItem>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent side="right" align="end" sideOffset={8} className={styles.content} aria-label={t("nav.notifications")}>
          <h2 className={styles.title}>{t("nav.notifications")}</h2>
          <NotificationsPanel center={center} />
        </PopoverContent>
      </Popover>
    </SidebarMenuItem>
  );
}
