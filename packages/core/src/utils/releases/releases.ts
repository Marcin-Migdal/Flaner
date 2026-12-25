import { getRowCount, isColliding, makeRoom, type DashboardWidget, type Grid, type Place, type WidgetSizes } from "../arrangement";

type Catalogue = {
  /** The sizes a widget allows now; undefined for a widget this version does not know */
  getSizes: (id: string) => WidgetSizes | undefined;
  /** Ids of widgets that no longer exist */
  withdrawn: string[];
};

const toNearest = (value: number, { min, max }: { min: number; max: number }) => Math.max(min, Math.min(max, value));

const fitGrid = (widgets: DashboardWidget[], grid: Grid, getSizes: Catalogue["getSizes"]): DashboardWidget[] => {
  const getSize = ({ id, [grid]: { w, h } }: DashboardWidget) => {
    const sizes = getSizes(id)?.[grid];
    return sizes && { w: toNearest(w, sizes.columns), h: toNearest(h, sizes.rows) };
  };

  // Shown widgets never overlap when they are saved: one that does was unknown then, and its place got taken
  const settled: DashboardWidget[] = [];
  const displaced: DashboardWidget[] = [];
  for (const widget of widgets) {
    if (!getSize(widget)) continue;
    const isTaken = settled.some((other) => isColliding(other[grid], widget[grid]));
    (isTaken ? displaced : settled).push(widget);
  }

  const isSettled = (id: string) => settled.some((widget) => widget.id === id);
  let fitted = widgets;
  for (const widget of settled) {
    const to = getSize(widget);
    const { w, h } = widget[grid];
    if (to && (to.w !== w || to.h !== h)) fitted = makeRoom(fitted, { grid, id: widget.id, to, isShown: isSettled });
  }

  let end = getRowCount(fitted.filter(({ id }) => isSettled(id)).map((widget) => widget[grid]));
  for (const widget of displaced) {
    const size = getSize(widget);
    if (!size) continue;
    const place: Place = { x: 0, y: end, ...size };
    fitted = fitted.map((other) => (other.id === widget.id ? { ...other, [grid]: place } : other));
    end += size.h;
  }
  return fitted;
};

/**
 * A saved arrangement as this version shows it. Withdrawn widgets are gone; one whose sizes changed takes the nearest
 * allowed size and its neighbours move down; one that is known again but has lost its place goes to the end. A widget
 * this version does not know is kept as it was saved.
 */
export const fitToCatalogue = (widgets: DashboardWidget[], { getSizes, withdrawn }: Catalogue): DashboardWidget[] => {
  const kept = widgets.filter(({ id }) => !withdrawn.includes(id));
  return fitGrid(fitGrid(kept, "phone", getSizes), "desktop", getSizes);
};

/**
 * For saving: a hidden widget whose place has been taken goes behind the shown ones in the list. The order means nothing
 * else, and tells `fitToCatalogue` which of the two has to give way once the hidden one is known again.
 */
export const moveTakenLast = (widgets: DashboardWidget[], isShown: (id: string) => boolean): DashboardWidget[] => {
  const shown = widgets.filter(({ id }) => isShown(id));
  const isTaken = (widget: DashboardWidget) =>
    !isShown(widget.id) &&
    shown.some((other) => isColliding(other.phone, widget.phone) || isColliding(other.desktop, widget.desktop));
  return [...widgets.filter((widget) => !isTaken(widget)), ...widgets.filter(isTaken)];
};

const getDay = (timestamp: string) => timestamp.slice(0, 10);

/**
 * The default of the time the account was created (ISO; the first one when unknown). `defaults` go from the oldest, each
 * with the day it was released. An account from that very day keeps the older one: it may have seen it already.
 */
export const pickDefault = <T extends { since: string }>(defaults: T[], createdAt: string | undefined): T =>
  defaults.filter(({ since }) => createdAt !== undefined && getDay(createdAt) > since).at(-1) ?? defaults[0];

type NewWidgetsOptions = {
  /** Never announced, whatever their date */
  neverNew: string[];
  /** When the account was created (ISO); while it is not known, no widget counts as new */
  createdAt: string | undefined;
  onDashboard: string[];
  dismissed: string[];
};

/** The widgets to announce: added since the account was created, not on the dashboard and not dismissed. */
export const getNewWidgets = <T extends { id: string; addedAt: string }>(
  widgets: T[],
  { neverNew, createdAt, onDashboard, dismissed }: NewWidgetsOptions,
): T[] =>
  widgets.filter(
    ({ id, addedAt }) =>
      createdAt !== undefined && getDay(createdAt) <= addedAt && ![...neverNew, ...onDashboard, ...dismissed].includes(id),
  );
