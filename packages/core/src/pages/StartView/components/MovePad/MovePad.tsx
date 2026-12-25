import { cn } from "@flaner/shared/utils";
import { Button } from "@flaner/ui-components";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Direction } from "../../../../utils/carriedWidget";
import { movePadStyles as styles } from "./MovePad.styles";

type MovePadProps = {
  /** The widget's name */
  name: string;
  /** The widget's height */
  rows: number;
  canMove: (direction: Direction) => boolean;
  onMove: (direction: Direction) => void;
  onDrop: () => void;
  onCancel: () => void;
};

/** A lower widget has room for the arrows only over its header too */
const MIN_ROWS_WITH_HEADER = 3;

/** The Enter that picked the widget up, still held, must not drop it at once */
const ignoreHeldEnter = (event: KeyboardEvent) => {
  if (event.key === "Enter" && event.repeat) event.preventDefault();
};

/** Four arrows, "Drop" and "Cancel" over a picked up widget. The keys are handled by the widget around it. */
export const MovePad = ({ name, rows, canMove, onMove, onDrop, onCancel }: MovePadProps) => {
  const { t } = useTranslation("common");
  const dropRef = useRef<HTMLButtonElement>(null);
  useEffect(() => dropRef.current?.focus({ preventScroll: true }), []);

  const renderArrow = (direction: Direction, Icon: LucideIcon, className?: string) => (
    <Button
      variant="outline"
      size="icon"
      className={cn(styles.button, className)}
      aria-label={t(`start.edit.${direction}`)}
      // Not `disabled`: the focus must stay on it at the edge
      aria-disabled={!canMove(direction)}
      onClick={() => onMove(direction)}
    >
      <Icon aria-hidden="true" />
    </Button>
  );

  return (
    // `application`: a screen reader passes the arrow keys on instead of reading the page with them
    <div
      role="application"
      aria-label={t("start.edit.moving", { name })}
      className={cn(styles.root, rows < MIN_ROWS_WITH_HEADER ? styles.low : styles.high)}
    >
      <div className={styles.buttons}>
        {renderArrow("up", ArrowUp, styles.up)}
        <Button variant="ghost" size="icon" className={styles.plainButton} aria-label={t("start.edit.cancelMove")} onClick={onCancel}>
          <X aria-hidden="true" />
        </Button>
        {renderArrow("left", ArrowLeft, styles.left)}
        <Button
          ref={dropRef}
          size="icon"
          className={styles.plainButton}
          aria-label={t("start.edit.drop")}
          onKeyDown={ignoreHeldEnter}
          onClick={onDrop}
        >
          <Check aria-hidden="true" />
        </Button>
        {renderArrow("right", ArrowRight)}
        {renderArrow("down", ArrowDown, styles.down)}
      </div>
    </div>
  );
};
