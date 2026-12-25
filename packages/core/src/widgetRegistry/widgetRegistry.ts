import { MFE_NAMES, type MfeName } from "@flaner/shared/constants";
import type { WidgetProps } from "@flaner/shared/types";
import { CalendarDays, ChartPie, Disc3, Inbox, PiggyBank, Receipt, Wallet, type LucideIcon } from "lucide-react";
import { renewableProvider, type RenewableProvider } from "../mf";
import { waitingWidgetProvider } from "../pages/StartView/components/WaitingWidget";
import type { WidgetSizes } from "../utils/arrangement";

type WidgetConfig = {
  /** Kept in saved dashboards: never renamed or reused */
  id: string;
  /** Texts in `common` */
  nameKey: string;
  descriptionKey: string;
  Icon: LucideIcon;
  sizes: WidgetSizes;
  /** The app the title leads to; none for a widget that gathers things from several apps */
  path?: string;
  /** The day it was released, "yyyy-MM-dd": announced to the accounts created until then */
  addedAt: string;
} & (RemoteContent | LocalContent);

type RemoteContent = {
  /** The app's federation name and the module it exposes for the widget (default export, `WidgetProps`) */
  app: MfeName;
  module: string;
};

/** Content that lives here in `core` */
type LocalContent = {
  app: "core";
  provider: RenewableProvider<WidgetProps>;
};

const DEFAULT_SIZES: WidgetConfig["sizes"] = {
  phone: { columns: { min: 1, max: 2 }, rows: { min: 2, max: 6 } },
  desktop: { columns: { min: 2, max: 4 }, rows: { min: 2, max: 8 } },
};

// Only widgets that exist: a new one is one more entry in the PR that builds it
const CONFIG: WidgetConfig[] = [
  {
    id: "waiting",
    nameKey: "start.widgets.waiting.name",
    descriptionKey: "start.widgets.waiting.description",
    Icon: Inbox,
    sizes: DEFAULT_SIZES,
    app: "core",
    provider: waitingWidgetProvider,
    addedAt: "2026-12-24",
  },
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
    id: "splits",
    nameKey: "start.widgets.splits.name",
    descriptionKey: "start.widgets.splits.description",
    Icon: Wallet,
    sizes: DEFAULT_SIZES,
    path: "/planning/splits",
    app: MFE_NAMES.PLANNING,
    module: "SplitsWidget",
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
  {
    id: "budget-transactions",
    nameKey: "start.widgets.budgetTransactions.name",
    descriptionKey: "start.widgets.budgetTransactions.description",
    Icon: Receipt,
    sizes: DEFAULT_SIZES,
    path: "/planning/budget/transactions",
    app: MFE_NAMES.PLANNING,
    module: "BudgetTransactionsWidget",
    addedAt: "2026-12-24",
  },
  {
    id: "budget-planner",
    nameKey: "start.widgets.budgetPlanner.name",
    descriptionKey: "start.widgets.budgetPlanner.description",
    Icon: PiggyBank,
    sizes: DEFAULT_SIZES,
    path: "/planning/budget/planner",
    app: MFE_NAMES.PLANNING,
    module: "BudgetPlannerWidget",
    addedAt: "2026-12-25",
  },
  {
    id: "spooler",
    nameKey: "start.widgets.spooler.name",
    descriptionKey: "start.widgets.spooler.description",
    Icon: Disc3,
    sizes: DEFAULT_SIZES,
    path: "/tools/spooler",
    app: MFE_NAMES.TOOLS,
    module: "SpoolerWidget",
    addedAt: "2026-12-24",
  },
];

export const createWidgetEntry = (widget: WidgetConfig) => {
  const provider = "provider" in widget ? widget.provider : renewableProvider<WidgetProps>(widget.app, widget.module);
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
