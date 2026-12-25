import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@flaner/ui-components";
import { Check, EllipsisVertical, Minus, Move, Plus, Trash2 } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { getSizeOptions, type Grid, type Place } from "../../../../utils/arrangement";
import type { WidgetEntry } from "../../../../widgetRegistry";
import { widgetEditMenuStyles as styles } from "./WidgetEditMenu.styles";

type WidgetEditMenuProps = {
  widget: WidgetEntry;
  grid: Grid;
  /** The widget's place on that grid */
  place: Place;
  onResize: (to: Partial<Pick<Place, "w" | "h">>) => void;
  /** Called once the menu is gone, so that it does not take the focus back */
  onMoveWithArrows: () => void;
  onRemove: () => void;
};

/** The ⋮ menu of a widget in edit mode: everything that dragging does, without dragging. */
export const WidgetEditMenu = ({ widget, grid, place, onResize, onMoveWithArrows, onRemove }: WidgetEditMenuProps) => {
  const { t } = useTranslation("common");
  const isMoveChosen = useRef(false);
  const { columns, rows } = widget.sizes[grid];
  const heightSteps = [
    { label: t("start.edit.lower"), Icon: Minus, height: place.h - 1 },
    { label: t("start.edit.higher"), Icon: Plus, height: place.h + 1 },
  ];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={styles.trigger} aria-label={t("start.edit.menu", { name: t(widget.nameKey) })}>
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className={styles.content}
        onCloseAutoFocus={(event) => {
          if (!isMoveChosen.current) return;
          isMoveChosen.current = false;
          event.preventDefault();
          onMoveWithArrows();
        }}
      >
        <DropdownMenuGroup aria-label={t("start.edit.size")}>
          {getSizeOptions(grid, columns).map((option) => {
            const isCurrent = option.columns === place.w;
            return (
              <DropdownMenuItem
                key={option.size}
                role="menuitemradio"
                aria-checked={isCurrent}
                onSelect={() => onResize({ w: option.columns })}
              >
                <Check aria-hidden="true" className={isCurrent ? undefined : styles.hiddenCheck} />
                {t(`start.edit.sizes.${option.size}`)}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <div className={styles.heightRow}>
          <span className={styles.heightLabel}>{t("start.edit.height", { rows: place.h })}</span>
          {heightSteps.map(({ label, Icon, height }) => (
            <DropdownMenuItem
              key={label}
              aria-label={label}
              disabled={height < rows.min || height > rows.max}
              className={styles.heightStep}
              onSelect={(event) => {
                // Stays open: the height is often changed by several rows
                event.preventDefault();
                onResize({ h: height });
              }}
            >
              <Icon aria-hidden="true" />
            </DropdownMenuItem>
          ))}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => (isMoveChosen.current = true)}>
          <Move aria-hidden="true" />
          {t("start.edit.moveWithArrows")}
        </DropdownMenuItem>
        <DropdownMenuItem className={styles.remove} onSelect={onRemove}>
          <Trash2 aria-hidden="true" />
          {t("start.edit.remove")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
