import { MFE_NAMES, type MfeName } from "@flaner/shared/constants";
import { CalendarPlus, HandCoins, PackagePlus, PiggyBank, Printer, Receipt, type LucideIcon } from "lucide-react";

type QuickActionBase = {
  /** Kept in saved dashboards: never renamed or reused */
  id: string;
  /** Text in `common` */
  labelKey: string;
  Icon: LucideIcon;
  /** The federation name of the app it belongs to */
  app: MfeName;
};

/** Opens a form on Start: the module the app exposes for it (default export, `QuickActionFormProps`) */
export type FormQuickAction = QuickActionBase & {
  module: string;
  /** The module that says when the action is greyed out and why (default export, `QuickActionCheckProps`) */
  check?: string;
};

/** Leads to an address of the app that opens the form there */
type LinkQuickAction = QuickActionBase & { path: string };

export type QuickAction = FormQuickAction | LinkQuickAction;

/** The quick actions that exist: a new one is one more entry in the PR that builds it. */
export const QUICK_ACTIONS: QuickAction[] = [
  {
    id: "addExpense",
    labelKey: "start.quickActions.addExpense",
    Icon: Receipt,
    app: MFE_NAMES.PLANNING,
    module: "AddExpenseForm",
    check: "SplitGroupCheck",
  },
  {
    id: "settleUp",
    labelKey: "start.quickActions.settleUp",
    Icon: HandCoins,
    app: MFE_NAMES.PLANNING,
    module: "AddSettlementForm",
    check: "SplitGroupCheck",
  },
  {
    id: "addEvent",
    labelKey: "start.quickActions.addEvent",
    Icon: CalendarPlus,
    app: MFE_NAMES.PLANNING,
    module: "AddEventForm",
  },
  {
    id: "recordPrint",
    labelKey: "start.quickActions.recordPrint",
    Icon: Printer,
    app: MFE_NAMES.TOOLS,
    module: "RecordPrintForm",
    check: "ActiveSpoolCheck",
  },
  {
    id: "addSpool",
    labelKey: "start.quickActions.addSpool",
    Icon: PackagePlus,
    app: MFE_NAMES.TOOLS,
    module: "AddSpoolForm",
    check: "TemplateCheck",
  },
  {
    // In the Budget, behind its own unlock
    id: "addTransaction",
    labelKey: "start.quickActions.addTransaction",
    Icon: PiggyBank,
    app: MFE_NAMES.PLANNING,
    path: "/planning/budget/transactions?add=1",
  },
];

/** Ids of actions that existed once: not drawn, and dropped from a dashboard when it is next saved */
export const WITHDRAWN_QUICK_ACTIONS: string[] = [];
