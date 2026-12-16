import { createContext } from "react";
import type { ImportPreviewRow } from "../../../../utils/statementImport";

/** A row without an amount can be checked once one is typed in; a pending card hold never. */
export const isSelectableRow = (row: ImportPreviewRow) => row.status !== "pending" && row.transaction.amount > 0;

/** A row the file gave no amount, still without one. */
export const needsAmount = (row: ImportPreviewRow | undefined) => !!row?.amountMissing && row.transaction.amount === 0;

export type ImportRowsState = {
  rowsById: ReadonlyMap<string, ImportPreviewRow>;
  /** Ids of the rows checked for import. */
  selected: ReadonlySet<string>;
  /** Rows carrying the Recurring? toggle and their guessed rule, in words. */
  recurringRules: ReadonlyMap<string, string>;
  /** Ids of the rows toggled Recurring?. */
  recurringOn: ReadonlySet<string>;
  /** Stable: the rows' memoised parts keep it as a prop. */
  onToggle: (transactionId: string, checked: boolean) => void;
  /** Stable, as `onToggle`. */
  onToggleRecurring: (transactionId: string, on: boolean) => void;
};

/**
 * The preview's state of every row, for the row slots below. The slots read it here, then hand their own row's values
 * as primitives to a memoised part: one checkbox re-renders one row's parts.
 */
export const ImportRowsContext = createContext<ImportRowsState | null>(null);
