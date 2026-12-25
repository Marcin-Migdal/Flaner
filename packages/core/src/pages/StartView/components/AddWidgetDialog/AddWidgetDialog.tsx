import { Badge, Dialog, DialogContent, DialogHeader, DialogTitle, EmptyState, OverflowTooltip } from "@flaner/ui-components";
import { CircleCheck, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { DashboardWidget } from "../../../../utils/arrangement";
import { WIDGETS, type WidgetEntry } from "../../../../widgetRegistry";
import { addWidgetDialogStyles as styles } from "./AddWidgetDialog.styles";

type AddWidgetDialogProps = {
  open: boolean;
  /** What is on the dashboard already */
  widgets: DashboardWidget[];
  /** Ids of the ones that get the "New" badge */
  newIds: string[];
  onAdd: (widget: WidgetEntry) => void;
  onClose: () => void;
  /** Once the window is gone: the moment to move the focus */
  onClosed: () => void;
};

/** The widgets that are not on the dashboard. Picking one closes the window. */
export const AddWidgetDialog = ({ open, widgets, newIds, onAdd, onClose, onClosed }: AddWidgetDialogProps) => {
  const { t } = useTranslation("common");
  // The list stays as it was while the window closes: another row would slide under the pointer
  const [listed, setListed] = useState(widgets);
  if (open && listed !== widgets) setListed(widgets);
  const available = WIDGETS.filter(({ id }) => !listed.some((widget) => widget.id === id));

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent
        aria-describedby={undefined}
        className={styles.content}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("start.edit.addWidget")}</DialogTitle>
        </DialogHeader>
        {available.length > 0 ? (
          <ul className={styles.list}>
            {available.map((widget) => {
              const name = t(widget.nameKey);
              return (
                <li key={widget.id}>
                  {/* Not a `ListItem`: the sentence wraps instead of being cut */}
                  <button type="button" className={styles.row} onClick={() => open && onAdd(widget)}>
                    <span aria-hidden="true" className={styles.icon}>
                      <widget.Icon />
                    </span>
                    <span className={styles.text}>
                      <span className={styles.heading}>
                        <OverflowTooltip content={name}>
                          <span className={styles.name}>{name}</span>
                        </OverflowTooltip>
                        {newIds.includes(widget.id) && (
                          <Badge variant="brand" size="sm">
                            {t("start.news.badge")}
                          </Badge>
                        )}
                      </span>
                      <span className={styles.description}>{t(widget.descriptionKey)}</span>
                    </span>
                    <Plus aria-hidden="true" className={styles.plus} />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState size="compact" className={styles.empty} icon={<CircleCheck />} title={t("start.edit.allAdded")} />
        )}
      </DialogContent>
    </Dialog>
  );
};
