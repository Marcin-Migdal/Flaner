import { getStretchCorner, limitMove, limitStretch, makeRoom, type DashboardWidget, type Grid, type Place, type WidgetSizes } from "../arrangement";

/** A widget picked up without dragging: moved and resized cell by cell until it is dropped */
export type CarriedWidget = {
  id: string;
  grid: Grid;
  /** The arrangement when it was picked up; every step is computed from it, as in a drag */
  base: DashboardWidget[];
  /** Where it was last moved to; resizing starts from there, like pulling its corner */
  anchor: Place;
  to: Place;
};

export type Direction = "up" | "down" | "left" | "right";

const STEPS: Record<Direction, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const pickUp = (widgets: DashboardWidget[], grid: Grid, id: string): CarriedWidget | null => {
  const origin = widgets.find((widget) => widget.id === id)?.[grid];
  return origin ? { id, grid, base: widgets, anchor: origin, to: origin } : null;
};

type StepLimits = {
  /** The sizes the widget allows on that grid */
  sizes: WidgetSizes[Grid];
  isShown: (id: string) => boolean;
};

/** One cell further, or one cell larger (right, down) or smaller. The same object when there is nowhere to go. */
export const stepCarried = (
  carried: CarriedWidget,
  { direction, isResize }: { direction: Direction; isResize: boolean },
  { sizes, isShown }: StepLimits,
): CarriedWidget => {
  const { id, grid, base, anchor, to } = carried;
  const { x, y } = STEPS[direction];

  if (isResize) {
    const next = limitStretch(anchor, { grid, corner: getStretchCorner(anchor, grid), sizes }, { w: to.w + x, h: to.h + y });
    return next.w === to.w && next.h === to.h ? carried : { ...carried, to: next };
  }

  // The limits of a drag, but for the size it has now
  const resized = base.map((widget) => (widget.id === id ? { ...widget, [grid]: { ...to, y: widget[grid].y } } : widget));
  const next = { ...to, ...limitMove(resized, { grid, id, isShown }, { x: to.x + x, y: to.y + y }) };
  return next.x === to.x && next.y === to.y ? carried : { ...carried, anchor: next, to: next };
};

/** All widgets as they would stand if it was dropped now */
export const arrangeCarried = ({ id, grid, base, to }: CarriedWidget, isShown: (id: string) => boolean) =>
  makeRoom(base, { grid, id, to, isShown });
