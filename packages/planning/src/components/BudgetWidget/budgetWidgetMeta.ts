import { MFE_NAMES } from "@flaner/shared/constants";
import type { QueryMeta } from "@tanstack/react-query";

/** The `meta` of every query of a Budget widget (see `WidgetProps`); keep one per widget, outside its component. */
export const budgetWidgetMeta = (id: string) => ({ widget: { id, remote: MFE_NAMES.PLANNING } }) satisfies QueryMeta;
