import type { DashboardWidget } from "../../utils/arrangement";

/** What the user arranges on Start: saved and undone as a whole */
export type DashboardArrangement = {
  widgets: DashboardWidget[];
  /** Ids of the quick actions, in order */
  quickActions: string[];
};

/** `dashboards/{uid}`. Ids this version does not know are kept as they are. */
export type DashboardDoc = {
  /** Missing: the user has never edited the dashboard */
  arrangement?: DashboardArrangement;
  /** Ids of new widgets whose announcement was dismissed */
  dismissedWidgets?: string[];
};
