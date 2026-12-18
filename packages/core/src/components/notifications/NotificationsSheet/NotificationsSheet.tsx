import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@flaner/ui-components";
import { useTranslation } from "react-i18next";
import type { NotificationCenter } from "../../../hooks/useNotificationCenter";
import { NotificationsPanel } from "../NotificationsPanel";
import { notificationsSheetStyles as styles } from "./NotificationsSheet.styles";

type NotificationsSheetProps = {
  center: NotificationCenter;
};

/** Phone: the notifications list as a bottom sheet over the page (opened from the menu, which closes). */
export function NotificationsSheet({ center }: NotificationsSheetProps) {
  const { t } = useTranslation("common");

  return (
    <Sheet open={center.open} onOpenChange={center.setOpen}>
      <SheetContent side="bottom" className={styles.content}>
        <SheetHeader className={styles.header}>
          <SheetTitle>{t("nav.notifications")}</SheetTitle>
          <SheetDescription className="sr-only">{t("notifications.description")}</SheetDescription>
        </SheetHeader>
        <div className={styles.body}>
          <NotificationsPanel center={center} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
