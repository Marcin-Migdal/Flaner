import { arrangeWidgets, getContentHeight, getGrid, type DashboardWidget, type Grid, type GridMode, type Place } from "../../../../utils/arrangement";
import { findWidget } from "../../../../widgetRegistry";
import { WidgetEditMenu } from "../WidgetEditMenu";
import { WidgetFrame } from "../WidgetFrame";
import { dashboardGridVariants } from "./DashboardGrid.styles";
import { getCell } from "./getCell";

/** What the edit mode can do with a widget; missing outside it */
export type DashboardGridEditing = {
  /** Moves or resizes a widget on one grid */
  onPlace: (grid: Grid, id: string, to: Partial<Place>) => void;
  onRemove: (id: string) => void;
};

type DashboardGridProps = {
  mode: GridMode;
  widgets: DashboardWidget[];
  editing?: DashboardGridEditing;
};

/** Draws the arrangement for the given grid. A widget missing from the catalogue is not drawn; its place stays empty. */
export const DashboardGrid = ({ mode, widgets, editing }: DashboardGridProps) => {
  const grid = getGrid(mode);

  return (
    <div className={dashboardGridVariants({ mode })}>
      {arrangeWidgets(widgets, mode).map(({ id, place, size }) => {
        const widget = findWidget(id);
        return (
          widget && (
            <WidgetFrame
              key={id}
              widget={widget}
              size={size}
              rows={place.h}
              contentHeight={getContentHeight(place.h, mode)}
              style={getCell(place, mode)}
              isEditing={!!editing}
              // The single column is for display only
              editMenu={
                editing &&
                mode !== "single" && (
                  <WidgetEditMenu
                    widget={widget}
                    grid={grid}
                    place={place}
                    onResize={(to) => editing.onPlace(grid, id, to)}
                    onRemove={() => editing.onRemove(id)}
                  />
                )
              }
            />
          )
        );
      })}
    </div>
  );
};
