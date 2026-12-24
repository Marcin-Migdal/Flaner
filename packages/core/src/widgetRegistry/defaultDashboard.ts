import type { DashboardArrangement } from "../api/dashboards/types";
import type { DashboardWidget } from "../utils/arrangement";

/**
 * The first default dashboard, in full. Widgets missing from the catalogue are not built yet and are not drawn
 * (Waiting for you #406, Splits #404, Budget Summary #410).
 */
export const DEFAULT_DASHBOARD: DashboardWidget[] = [
  { id: "waiting", phone: { x: 0, y: 0, w: 2, h: 3 }, desktop: { x: 0, y: 0, w: 3, h: 3 } },
  { id: "calendar", phone: { x: 0, y: 3, w: 1, h: 2 }, desktop: { x: 3, y: 0, w: 3, h: 3 } },
  { id: "splits", phone: { x: 1, y: 3, w: 1, h: 2 }, desktop: { x: 0, y: 3, w: 3, h: 3 } },
  { id: "budget-summary", phone: { x: 0, y: 5, w: 2, h: 3 }, desktop: { x: 3, y: 3, w: 3, h: 3 } },
];

/**
 * The default dashboard's quick actions, in order (ids from `quickActionRegistry`). One missing from the catalogue is
 * not built yet and is not drawn (Add an expense #420).
 */
export const DEFAULT_QUICK_ACTIONS: string[] = ["addExpense", "addEvent", "addTransaction"];

/** What a user who has never edited the dashboard sees */
export const DEFAULT_ARRANGEMENT: DashboardArrangement = { widgets: DEFAULT_DASHBOARD, quickActions: DEFAULT_QUICK_ACTIONS };
