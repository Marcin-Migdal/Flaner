import type { WidgetSize } from "@flaner/shared/types";

/** A widget's position and size on one grid, in grid cells */
export type Place = { x: number; y: number; w: number; h: number };

/** The grids that have their own arrangement */
export type Grid = "phone" | "desktop";

/** One widget of the dashboard */
export type DashboardWidget = { id: string } & Record<Grid, Place>;

/** `single`: too narrow even for the phone grid, so the widgets stand in one column (display only) */
export type GridMode = Grid | "single";

export type ArrangedWidget = { id: string; place: Place; size: WidgetSize };

// In rem, so they follow the browser's font size: 700 px and 280 px at the default 16 px
const DESKTOP_MIN_WIDTH = 43.75;
const PHONE_MIN_WIDTH = 17.5;

// In rem, drawn by `DashboardGrid.styles.ts` (rows, gaps) and `WidgetFrame.styles.ts` (header, bottom padding)
export const ROW_HEIGHT = 5;
export const GAP: Record<GridMode, number> = { phone: 0.75, desktop: 1, single: 0.75 };
const FRAME_HEIGHT = 4;

/** The grid for a dashboard `width` rem wide (the dashboard itself, not the window) */
export const getGridMode = (width: number): GridMode => {
  if (width >= DESKTOP_MIN_WIDTH) return "desktop";
  return width >= PHONE_MIN_WIDTH ? "phone" : "single";
};

export const GRID_COLUMNS: Record<Grid, number> = { phone: 2, desktop: 6 };

const SIZES: Record<Grid, { size: WidgetSize; columns: number }[]> = {
  phone: [
    { size: "small", columns: 1 },
    { size: "large", columns: 2 },
  ],
  desktop: [
    { size: "small", columns: 2 },
    { size: "medium", columns: 3 },
    { size: "large", columns: 4 },
  ],
};

/** The size variants a widget allows on a grid, each with the columns it takes */
export const getSizeOptions = (grid: Grid, { min, max }: { min: number; max: number }) =>
  SIZES[grid].filter(({ columns }) => columns >= min && columns <= max);

/** Columns alone pick the size variant; a phone has no medium */
const getSize = (columns: number, grid: Grid): WidgetSize =>
  [...SIZES[grid]].reverse().find((option) => columns >= option.columns)?.size ?? "small";

/** The arrangement a mode shows: a single column stands in the order of the phone's */
export const getGrid = (mode: GridMode): Grid => (mode === "desktop" ? "desktop" : "phone");

const inReadingOrder = (a: Place, b: Place) => a.y - b.y || a.x - b.x;

/** The widgets as one grid shows them, in reading order (the order of the DOM) */
export const arrangeWidgets = (widgets: DashboardWidget[], mode: GridMode): ArrangedWidget[] => {
  const grid = getGrid(mode);
  return widgets
    .map((widget) => ({ id: widget.id, place: widget[grid], size: getSize(widget[grid].w, grid) }))
    .sort((a, b) => inReadingOrder(a.place, b.place));
};

/** Height in rem of `rows` rows with the gaps between them */
export const getGridHeight = (rows: number, mode: GridMode) => rows * ROW_HEIGHT + (rows - 1) * GAP[mode];

/** Height in rem left for the content of a widget `rows` high, below the frame's header */
export const getContentHeight = (rows: number, mode: GridMode) => getGridHeight(rows, mode) - FRAME_HEIGHT;

/** Rows down to the bottom of the lowest place */
export const getRowCount = (places: Place[]) => Math.max(0, ...places.map(({ y, h }) => y + h));

export const isColliding = (a: Place, b: Place) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

type WidgetChange = {
  grid: Grid;
  id: string;
  /** The new position, size, or both */
  to: Partial<Place>;
  /** Widgets that are not shown keep their places and are in nobody's way */
  isShown: (id: string) => boolean;
};

/**
 * Moves or resizes a widget on one grid. A widget it hits takes the place it left when that fits, otherwise it goes down
 * past everything in its way. A gesture calls this with the arrangement it started with, never with the previous
 * step's result, so pushed widgets return when the moved one goes on.
 */
export const makeRoom = (widgets: DashboardWidget[], { grid, id, to, isShown }: WidgetChange): DashboardWidget[] => {
  const origin = widgets.find((widget) => widget.id === id)?.[grid];
  if (!origin) return widgets;

  const keepOnGrid = (place: Place): Place => ({ ...place, x: Math.min(place.x, GRID_COLUMNS[grid] - place.w) });
  const moved = keepOnGrid({ ...origin, ...to });
  const placed = new Map([[id, moved]]);
  const waiting = widgets
    .filter((widget) => widget.id !== id && isShown(widget.id))
    .map((widget) => ({ id: widget.id, place: widget[grid] }))
    .sort((a, b) => inReadingOrder(a.place, b.place));

  for (let next = waiting.shift(); next; next = waiting.shift()) {
    const { id: nextId, place } = next;
    const freed = keepOnGrid({ ...place, x: origin.x, y: origin.y });
    const others = [...placed.values(), ...waiting.map((other) => other.place)];
    if (isColliding(place, moved) && !others.some((other) => isColliding(freed, other))) {
      placed.set(nextId, freed);
      continue;
    }

    let lowered = place;
    const findObstacle = () => [...placed.values()].find((other) => isColliding(lowered, other));
    for (let obstacle = findObstacle(); obstacle; obstacle = findObstacle()) lowered = { ...lowered, y: obstacle.y + obstacle.h };
    placed.set(nextId, lowered);
  }

  return widgets.map((widget) => ({ ...widget, [grid]: placed.get(widget.id) ?? widget[grid] }));
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

type Range = { min: number; max: number };

/** The sizes a widget allows on each grid, in cells */
export type WidgetSizes = Record<Grid, { columns: Range; rows: Range }>;

type NewWidget = Pick<WidgetChange, "id" | "isShown"> & {
  sizes: WidgetSizes;
};

/** A new widget is as wide as a whole phone and medium on a desktop, unless it does not allow that */
const NEW_WIDGET_SIZE: Record<Grid, { w: number; h: number }> = { phone: { w: 2, h: 3 }, desktop: { w: 3, h: 3 } };

/** Adds a widget to both grids, in a new row below everything that is shown there. */
export const addToEnd = (widgets: DashboardWidget[], { id, sizes, isShown }: NewWidget): DashboardWidget[] => {
  if (widgets.some((widget) => widget.id === id)) return widgets;

  const shown = widgets.filter((widget) => isShown(widget.id));
  const getEnd = (grid: Grid): Place => ({
    x: 0,
    y: Math.max(0, ...shown.map(({ [grid]: { y, h } }) => y + h)),
    w: clamp(NEW_WIDGET_SIZE[grid].w, sizes[grid].columns.min, sizes[grid].columns.max),
    h: clamp(NEW_WIDGET_SIZE[grid].h, sizes[grid].rows.min, sizes[grid].rows.max),
  });
  return [...widgets, { id, phone: getEnd("phone"), desktop: getEnd("desktop") }];
};

/** How many empty rows below the last widget another one can be dragged to */
const ROWS_BELOW = 2;

/** The nearest position a widget can be dragged to. One that already stands lower than the limit may stay there. */
export const limitMove = (
  widgets: DashboardWidget[],
  { grid, id, isShown }: Omit<WidgetChange, "to">,
  to: Pick<Place, "x" | "y">,
): Pick<Place, "x" | "y"> => {
  const origin = widgets.find((widget) => widget.id === id)?.[grid];
  if (!origin) return to;
  const others = widgets.filter((widget) => widget.id !== id && isShown(widget.id)).map((widget) => widget[grid]);
  return {
    x: clamp(to.x, 0, GRID_COLUMNS[grid] - origin.w),
    y: clamp(to.y, 0, Math.max(origin.y, getRowCount(others) + ROWS_BELOW)),
  };
};

/** The bottom corner a widget is stretched from */
export type StretchCorner = "left" | "right";

/** The left one when the widget touches the right edge, where there is no room to stretch (unless it is as wide as the grid) */
export const getStretchCorner = ({ x, w }: Place, grid: Grid): StretchCorner =>
  x > 0 && x + w === GRID_COLUMNS[grid] ? "left" : "right";

type StretchLimits = {
  grid: Grid;
  corner: StretchCorner;
  /** The sizes the widget allows on that grid */
  sizes: { columns: { min: number; max: number }; rows: { min: number; max: number } };
};

/** The columns a widget can be stretched to before it reaches its largest size or the edge of the grid */
export const getMaxColumns = ({ x, w }: Place, { grid, corner, sizes }: StretchLimits) =>
  Math.min(sizes.columns.max, corner === "left" ? x + w : GRID_COLUMNS[grid] - x);

/** The nearest size a widget can be stretched to; the corner opposite the pulled one stays in place. */
export const limitStretch = (origin: Place, limits: StretchLimits, to: Pick<Place, "w" | "h">): Place => {
  const { corner, sizes } = limits;
  const w = clamp(to.w, sizes.columns.min, getMaxColumns(origin, limits));
  return { x: corner === "left" ? origin.x + origin.w - w : origin.x, y: origin.y, w, h: clamp(to.h, sizes.rows.min, sizes.rows.max) };
};
