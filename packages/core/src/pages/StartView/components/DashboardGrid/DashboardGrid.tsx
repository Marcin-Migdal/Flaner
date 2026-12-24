import { arrangeWidgets, getContentHeight, type DashboardWidget, type GridMode, type Place } from "../../../../utils/arrangement";
import { WIDGETS } from "../../../../widgetRegistry";
import { WidgetFrame } from "../WidgetFrame";
import { dashboardGridVariants } from "./DashboardGrid.styles";
import { useGridMode } from "./useGridMode";

const getCell = ({ x, y, w, h }: Place, mode: GridMode) =>
  mode === "single"
    ? { gridColumn: "auto", gridRow: `span ${h}` }
    : { gridColumn: `${x + 1} / span ${w}`, gridRow: `${y + 1} / span ${h}` };

/** Draws the arrangement for the width it gets. A widget missing from the catalogue is not drawn; its place stays empty. */
export const DashboardGrid = ({ widgets }: { widgets: DashboardWidget[] }) => {
  const { ref, mode } = useGridMode();

  return (
    <div ref={ref} className={dashboardGridVariants({ mode })}>
      {mode &&
        arrangeWidgets(widgets, mode).map(({ id, place, size }) => {
          const widget = WIDGETS.find((entry) => entry.id === id);
          return (
            widget && (
              <WidgetFrame
                key={id}
                widget={widget}
                size={size}
                rows={place.h}
                contentHeight={getContentHeight(place.h, mode)}
                style={getCell(place, mode)}
              />
            )
          );
        })}
    </div>
  );
};
