import type { WidgetSize } from "@flaner/shared/types";

/** A widget's position and size on one grid, in grid cells */
export type Place = { x: number; y: number; w: number; h: number };

/** One widget of the dashboard; the phone and the desktop grid each have their own arrangement */
export type DashboardWidget = { id: string; phone: Place; desktop: Place };

/** `single`: too narrow even for the phone grid, so the widgets stand in one column (display only) */
export type GridMode = "phone" | "desktop" | "single";

export type ArrangedWidget = { id: string; place: Place; size: WidgetSize };

// In rem, so they follow the browser's font size: 700 px and 280 px at the default 16 px
const DESKTOP_MIN_WIDTH = 43.75;
const PHONE_MIN_WIDTH = 17.5;

// In rem, drawn by `DashboardGrid.styles.ts` (rows, gaps) and `WidgetFrame.styles.ts` (header, bottom padding)
const ROW_HEIGHT = 5;
const GAP: Record<GridMode, number> = { phone: 0.75, desktop: 1, single: 0.75 };
const FRAME_HEIGHT = 4;

/** The grid for a dashboard `width` rem wide (the dashboard itself, not the window) */
export const getGridMode = (width: number): GridMode => {
  if (width >= DESKTOP_MIN_WIDTH) return "desktop";
  return width >= PHONE_MIN_WIDTH ? "phone" : "single";
};

/** Columns alone pick the size variant; a phone has no medium */
const getSize = (columns: number, grid: "phone" | "desktop"): WidgetSize => {
  if (grid === "phone") return columns === 1 ? "small" : "large";
  if (columns <= 2) return "small";
  return columns === 3 ? "medium" : "large";
};

/** The widgets as one grid shows them, in reading order (the order of the DOM) */
export const arrangeWidgets = (widgets: DashboardWidget[], mode: GridMode): ArrangedWidget[] => {
  const grid = mode === "desktop" ? "desktop" : "phone";
  return widgets
    .map((widget) => ({ id: widget.id, place: widget[grid], size: getSize(widget[grid].w, grid) }))
    .sort((a, b) => a.place.y - b.place.y || a.place.x - b.place.x);
};

/** Height in rem left for the content of a widget `rows` high, below the frame's header */
export const getContentHeight = (rows: number, mode: GridMode) => rows * ROW_HEIGHT + (rows - 1) * GAP[mode] - FRAME_HEIGHT;
