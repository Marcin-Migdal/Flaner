import { Button, OverflowTooltip } from "@flaner/ui-components";
import { Sparkles, X } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { WidgetEntry } from "../../../../widgetRegistry";
import { widgetAnnouncementStyles as styles } from "./WidgetAnnouncement.styles";

type WidgetAnnouncementProps = {
  /** At least one */
  widgets: WidgetEntry[];
  onAdd: () => void;
  onDismiss: () => void;
};

/** One line above the widgets that names the new ones. */
export const WidgetAnnouncement = ({ widgets, onAdd, onDismiss }: WidgetAnnouncementProps) => {
  const { t } = useTranslation("common");
  const textId = useId();
  const text = t("start.news.widgets", { count: widgets.length, names: widgets.map(({ nameKey }) => t(nameKey)).join(", ") });

  return (
    <div role="group" aria-labelledby={textId} className={styles.root}>
      <Sparkles aria-hidden="true" className={styles.icon} />
      <OverflowTooltip content={text}>
        <p id={textId} className={styles.text}>
          {text}
        </p>
      </OverflowTooltip>
      <Button variant="outline" size="lg" onClick={onAdd}>
        {t("start.news.add")}
      </Button>
      <Button variant="ghost" size="icon" aria-label={t("start.news.dismiss")} onClick={onDismiss}>
        <X aria-hidden="true" />
      </Button>
    </div>
  );
};
