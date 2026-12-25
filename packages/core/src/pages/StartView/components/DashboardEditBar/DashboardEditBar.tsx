import { Button } from "@flaner/ui-components";
import { Plus, Undo2 } from "lucide-react";
import { useId, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { dashboardEditBarStyles as styles } from "./DashboardEditBar.styles";

type DashboardEditBarProps = {
  /** Takes the focus when the element that had it is gone */
  ref: Ref<HTMLElement>;
  canUndo: boolean;
  onCancel: () => void;
  onUndo: () => void;
  /** Takes the focus back when the window it opens is closed */
  addButtonRef: Ref<HTMLButtonElement>;
  onAddWidget: () => void;
  onDone: () => void;
};

/** Stands in place of the heading in edit mode and sticks to the top of the window. */
export const DashboardEditBar = ({ ref, canUndo, onCancel, onUndo, addButtonRef, onAddWidget, onDone }: DashboardEditBarProps) => {
  const { t } = useTranslation("common");
  const titleId = useId();

  return (
    <section ref={ref} tabIndex={-1} aria-labelledby={titleId} className={styles.root}>
      <h1 id={titleId} className="sr-only">
        {t("start.edit.title")}
      </h1>
      <Button variant="outline" size="lg" onClick={onCancel}>
        {t("cancel")}
      </Button>
      <Button variant="ghost" size="lg" disabled={!canUndo} onClick={onUndo}>
        <Undo2 aria-hidden="true" />
        <span className={styles.undoText}>{t("start.edit.undo")}</span>
      </Button>
      <p className={styles.hint}>
        <span className={styles.hintMouse}>{t("start.edit.hint")}</span>
        <span className={styles.hintTouch}>{t("start.edit.hintTouch")}</span>
      </p>
      <Button
        ref={addButtonRef}
        variant="outline"
        size="lg"
        className={styles.add}
        aria-label={t("start.edit.addWidget")}
        onClick={onAddWidget}
      >
        <Plus aria-hidden="true" />
        {t("start.edit.widget")}
      </Button>
      <Button size="lg" onClick={onDone}>
        {t("start.edit.done")}
      </Button>
    </section>
  );
};
