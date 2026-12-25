import type { DashboardArrangement } from "../api/dashboards/types";
import { DEFAULT_ARRANGEMENT } from "./defaultDashboard";

/** What a release changes for the dashboards that already exist (spec #399, "Defaults and releases") */

type DefaultDashboard = {
  /** The day it was released, "yyyy-MM-dd": older accounts that have never edited theirs keep the one before */
  since: string;
  arrangement: DashboardArrangement;
};

/**
 * Every default dashboard so far, from the oldest. A new one is one more entry, never a change of an old one, which some
 * users still see. The first one is for every account older than the second.
 */
export const DEFAULT_DASHBOARDS: DefaultDashboard[] = [{ since: "2026-12-24", arrangement: DEFAULT_ARRANGEMENT }];

/** What "Restore default" gives, also to an older account */
export const getNewestDefault = (): DashboardArrangement => DEFAULT_DASHBOARDS[DEFAULT_DASHBOARDS.length - 1].arrangement;

/** The widgets of the first release: never announced, whatever their `addedAt` */
export const FIRST_WIDGETS: string[] = [
  "waiting",
  "calendar",
  "splits",
  "spooler",
  "budget-summary",
  "budget-transactions",
  "budget-planner",
];

/**
 * Ids of widgets taken out of the catalogue for good. Without its id here a missing widget counts as one from a newer
 * version, so it would stay in saved dashboards.
 */
export const WITHDRAWN_WIDGETS: string[] = [];
