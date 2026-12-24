import { MFE_NAMES, type MfeName } from "@flaner/shared/constants";
import type { WidgetProps } from "@flaner/shared/types";
import { CalendarDays, ChartPie, type LucideIcon } from "lucide-react";
import { renewableProvider } from "../mf";
import type { Grid } from "../utils/arrangement";

type Range = { min: number; max: number };

type WidgetConfig = {
  /** Kept in saved dashboards: never renamed or reused */
  id: string;
  /** Texts in `common` */
  nameKey: string;
  descriptionKey: string;
  Icon: LucideIcon;
  /** Allowed sizes on each grid, in cells */
  sizes: Record<Grid, { columns: Range; rows: Range }>;
  /** The app the title leads to */
  path: string;
  /** The app's federation name and the module it exposes for the widget (default export, `WidgetProps`) */
  app: MfeName;
  module: string;
  /** The day it was released, "yyyy-MM-dd" */
  addedAt: string;
};

const DEFAULT_SIZES: WidgetConfig["sizes"] = {
  phone: { columns: { min: 1, max: 2 }, rows: { min: 2, max: 6 } },
  desktop: { columns: { min: 2, max: 4 }, rows: { min: 2, max: 8 } },
};

// Only widgets that exist: a new one is one more entry in the PR that builds it
const CONFIG: WidgetConfig[] = [
  {
    id: "calendar",
    nameKey: "start.widgets.calendar.name",
    descriptionKey: "start.widgets.calendar.description",
    Icon: CalendarDays,
    sizes: DEFAULT_SIZES,
    path: "/planning/scheduling",
    app: MFE_NAMES.PLANNING,
    module: "CalendarWidget",
    addedAt: "2026-12-24",
  },
  {
    id: "budget-summary",
    nameKey: "start.widgets.budgetSummary.name",
    descriptionKey: "start.widgets.budgetSummary.description",
    Icon: ChartPie,
    sizes: { phone: DEFAULT_SIZES.phone, desktop: { ...DEFAULT_SIZES.desktop, rows: { min: 2, max: 6 } } },
    path: "/planning/budget/summary",
    app: MFE_NAMES.PLANNING,
    module: "BudgetSummaryWidget",
    addedAt: "2026-12-24",
  },
];

export const createWidgetEntry = (widget: WidgetConfig) => {
  const provider = renewableProvider<WidgetProps>(widget.app, widget.module);
  return {
    ...widget,
    get Component() {
      return provider.Component;
    },
    /** After a failure: the next mount loads the module again */
    renew: provider.renew,
  };
};

/** The widget catalogue. Each module loads when its widget is first drawn. */
export const WIDGETS = CONFIG.map(createWidgetEntry);

export type WidgetEntry = ReturnType<typeof createWidgetEntry>;

/** Undefined for a widget this version does not know: it is not drawn, but stays in the saved dashboard */
export const findWidget = (id: string): WidgetEntry | undefined => WIDGETS.find((widget) => widget.id === id);
