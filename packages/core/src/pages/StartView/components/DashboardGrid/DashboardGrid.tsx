import { cn, toast } from "@flaner/shared/utils";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  arrangeWidgets,
  getContentHeight,
  getGrid,
  getGridHeight,
  getRowCount,
  getStretchCorner,
  GRID_COLUMNS,
  type DashboardWidget,
  type Grid,
  type GridMode,
  type Place,
} from "../../../../utils/arrangement";
import { findWidget } from "../../../../widgetRegistry";
import { MovePad } from "../MovePad";
import { WidgetEditMenu } from "../WidgetEditMenu";
import { WidgetFrame } from "../WidgetFrame";
import { dashboardGridStyles as styles, dashboardGridVariants } from "./DashboardGrid.styles";
import type * as DragLayerModule from "./DragLayer";
import { getCell } from "./getCell";
import { useCarriedWidget } from "./useCarriedWidget";
import { useGestures, type DragEngine } from "./useGestures";

/** What the edit mode can do with a widget; missing outside it */
export type DashboardGridEditing = {
  /** Moves or resizes a widget on one grid */
  onPlace: (grid: Grid, id: string, to: Partial<Place>) => void;
  onRemove: (id: string) => void;
  /** A widget is going to be moved without dragging */
  onPickUp: () => void;
};

type DashboardGridProps = {
  mode: GridMode;
  widgets: DashboardWidget[];
  editing?: DashboardGridEditing;
  /** Opens edit mode when a widget is held with a finger; missing where nothing can be edited */
  onHold?: () => void;
  /** Tells a screen reader what has just happened to a widget */
  onAnnounce: (text: string) => void;
};

/** With the grid library, so only for edit mode */
const loadDragLayer = () => import("./DragLayer");

/** Draws the arrangement for the given grid. A widget missing from the catalogue is not drawn; its place stays empty. */
export const DashboardGrid = ({ mode, widgets, editing, onHold, onAnnounce }: DashboardGridProps) => {
  const { t } = useTranslation("common");
  const rootRef = useRef<HTMLDivElement>(null);
  const [dragLayer, setDragLayer] = useState<typeof DragLayerModule | null>(null);
  const [engine, setEngine] = useState<DragEngine | null>(null);
  const [preview, setPreview] = useState<DragLayerModule.Preview | null>(null);
  const grid = getGrid(mode);
  const isEditing = !!editing;

  useEffect(() => {
    if (!isEditing) return;
    let isCurrent = true;
    loadDragLayer().then(
      (module) => isCurrent && setDragLayer(module),
      () => isCurrent && toast.failure(t("start.edit.dragFailed")),
    );
    return () => {
      isCurrent = false;
    };
  }, [isEditing, t]);

  const keysId = useId();
  const carrying = useCarriedWidget({ rootRef, grid, widgets, editing, isDragging: !!preview, announce: onAnnounce });
  const { carried } = carrying;
  // One way at a time: a carried widget is not dragged, nor is another one meanwhile
  useGestures({ rootRef, isEditing, engine: carried ? null : engine, onHold });

  const isShown = ({ id }: { id: string }) => !!findWidget(id);
  const drawn = carried?.widgets ?? widgets;
  const shown = arrangeWidgets(preview?.widgets ?? drawn, mode).filter(isShown);
  const rows = getRowCount(shown.map(({ place }) => place)) + 1;

  return (
    <div ref={rootRef} className={styles.root} style={editing && { minHeight: `${getGridHeight(rows, mode)}rem` }}>
      {editing && (
        <div aria-hidden="true" className={cn(dashboardGridVariants({ mode }), styles.cells)}>
          {Array.from({ length: rows * GRID_COLUMNS[grid] }, (_, index) => (
            <span key={index} data-cell className={styles.cell} />
          ))}
        </div>
      )}
      {editing && dragLayer && (
        <dragLayer.DragLayer
          key={grid}
          rootRef={rootRef}
          grid={grid}
          widgets={drawn}
          onReady={setEngine}
          onPreview={setPreview}
          onPlace={editing.onPlace}
        />
      )}
      {editing && (
        <p id={keysId} hidden>
          {t("start.edit.keys")}
        </p>
      )}
      <div className={dashboardGridVariants({ mode })}>
        {/* In the order from before the gesture: a widget under a finger must not change its place in the DOM */}
        {arrangeWidgets(widgets, mode).map(({ id, place: placeBefore }) => {
          const widget = findWidget(id);
          const arranged = shown.find((other) => other.id === id);
          if (!widget || !arranged) return null;
          const { place, size } = arranged;
          const isLifted = preview?.id === id;
          const isCarried = carried?.id === id;
          return (
            <WidgetFrame
              key={id}
              widget={widget}
              size={size}
              rows={place.h}
              contentHeight={getContentHeight(place.h, mode)}
              isOneColumnPhone={grid === "phone" && size === "small"}
              style={getCell(place, mode)}
              isLifted={isLifted}
              stretchCorner={
                // The pulled corner does not jump to the other side on the way
                engine && !isCarried ? getStretchCorner(isLifted && preview.kind === "stretch" ? placeBefore : place, grid) : undefined
              }
              editMenu={
                editing && (
                  <WidgetEditMenu
                    widget={widget}
                    grid={grid}
                    place={place}
                    onResize={(to) => carrying.resize(id, to)}
                    onMoveWithArrows={() => carrying.pickUp(id)}
                    onRemove={() => carrying.remove(id)}
                  />
                )
              }
              keyboard={editing && { ...carrying.getHandlers(id), "aria-describedby": keysId }}
              movePad={
                isCarried && (
                  <MovePad
                    name={t(widget.nameKey)}
                    rows={place.h}
                    canMove={carrying.canMove}
                    onMove={(direction) => carrying.step(direction, false)}
                    onDrop={carrying.drop}
                    onCancel={carrying.cancel}
                  />
                )
              }
            />
          );
        })}
      </div>
    </div>
  );
};
