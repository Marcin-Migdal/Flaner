import type { BudgetMonth } from "../../api/budget";
import type { StatementBank, StatementErrorRow } from "../../utils/statementImport";

/** A statement file read in the File step. */
export type ImportFile = {
  name: string;
  /** Recognized from the header; `null` when no bank is. */
  bank: StatementBank | null;
  /** Every record of the file, header first. */
  records: string[][];
};

export type ImportResult = {
  imported: { accountName: string; count: number }[];
  /** Recurring transactions created from the rows toggled Recurring?. */
  recurring: number;
  /** Rows of bank accounts skipped in Settings. */
  skipped: number;
  /** Duplicate rows left unchecked. */
  duplicates: number;
  /** The payee of each pending card hold (one per row, not imported). */
  pending: string[];
  /** The rows that could not be read. */
  errors: StatementErrorRow[];
  /** Imported transactions whose category is unconfirmed (a rule's guess); uncategorized rows are not counted. */
  unconfirmed: number;
  /** The month of the newest imported transaction, `null` when nothing was imported. */
  newestMonth: BudgetMonth | null;
};
