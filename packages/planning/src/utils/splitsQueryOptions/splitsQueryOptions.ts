import { MFE_NAMES } from "@flaner/shared/constants";

/**
 * Marks the queries as the Splits widget's (see `WidgetProps`). Everything on Start that reads the split groups uses it:
 * they share one query, which keeps the options of whoever rendered last.
 */
export const SPLITS_QUERY_OPTIONS = { meta: { widget: { id: "splits", remote: MFE_NAMES.PLANNING } } };
