import { MFE_NAMES } from "@flaner/shared/constants";

/**
 * Marks the queries as the Spooler widget's (see `WidgetProps`). Everything on Start that reads the unfinished spools
 * uses it: they share one query, which keeps the options of whoever rendered last.
 */
export const SPOOLER_WIDGET_META = { widget: { id: "spooler", remote: MFE_NAMES.TOOLS } };

/** For what only the quick actions read: a failure shows in the form, or not at all for a check, never as a toast */
export const QUICK_ACTIONS_META = { widget: { id: "quick-actions", remote: MFE_NAMES.TOOLS } };
