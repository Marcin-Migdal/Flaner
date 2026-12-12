import type { BudgetMonth, BudgetTransaction } from "../../../api/budget";
import type { ExchangeRate } from "../../../api/splits";
import { monthOfDate } from "../../monthLedger";
import { computeImportHashes } from "../importHash";
import { isStatementErrorRow, isStatementTransactionRow, type StatementErrorRow, type StatementRow } from "../types";

/** New: imported unless unchecked. Duplicate: already in the account, skipped unless checked. Pending: never imported. */
export type ImportPreviewStatus = "new" | "duplicate" | "pending";

export type ImportPreviewRow = {
  status: ImportPreviewStatus;
  rowNumber: number;
  /** Preview id `row-<rowNumber>`; the import gives the stored transaction its own id. */
  transaction: BudgetTransaction;
  /** The file gives no amount: unchecked (and not importable) while it is 0. */
  amountMissing?: true;
  /** The missing amount was filled in from the recurring transaction the row belongs to. */
  amountFromRecurring?: true;
};

export type ImportPreview = {
  /** Newest first. */
  rows: ImportPreviewRow[];
  errors: StatementErrorRow[];
};

export type ImportPreviewInput = {
  rows: StatementRow[];
  /** Every row goes to this account (the caller splits a multi-account file by its mapping). */
  accountId: string;
  /** For rows whose file gives no currency. */
  fallbackCurrency: string;
  mainCurrency: string;
  fileName: string;
  /** The account's stored transactions of the months `from`..`to`. */
  loadTransactions: (range: { from: BudgetMonth; to: BudgetMonth }) => Promise<BudgetTransaction[]>;
  /** The `currency` → main currency rate of `date`. */
  getRate: (currency: string, date: string) => Promise<ExchangeRate>;
};

/**
 * The import preview of parsed statement rows: dedup hashes frozen from the rows as read, duplicates found by
 * comparing them with the account's stored transactions in the file's months, and amounts converted at one rate
 * request per distinct (currency, date).
 */
export const buildImportPreview = async ({
  rows,
  accountId,
  fallbackCurrency,
  mainCurrency,
  fileName,
  loadTransactions,
  getRate,
}: ImportPreviewInput): Promise<ImportPreview> => {
  const errors = rows.filter(isStatementErrorRow);
  const readRows = rows.filter(isStatementTransactionRow);
  if (readRows.length === 0) return { rows: [], errors };

  const months = readRows.map((row) => monthOfDate(row.date)).sort();
  const [hashes, stored] = await Promise.all([
    computeImportHashes(readRows, accountId),
    loadTransactions({ from: months[0], to: months[months.length - 1] }),
  ]);
  const storedHashes = new Set(stored.map((transaction) => transaction.importHash));

  const rates = new Map<string, Promise<ExchangeRate>>();
  const rateOf = (currency: string, date: string) => {
    if (currency === mainCurrency) return Promise.resolve({ rate: 1, date });
    const key = `${currency}|${date}`;
    const rate = rates.get(key) ?? getRate(currency, date);
    rates.set(key, rate);
    return rate;
  };

  const previewRows = await Promise.all(
    readRows.map(async (row, index): Promise<ImportPreviewRow> => {
      const currency = row.currency ?? fallbackCurrency;
      const rate = await rateOf(currency, row.date);
      const importHash = hashes[index];

      return {
        status: row.pending ? "pending" : storedHashes.has(importHash) ? "duplicate" : "new",
        rowNumber: row.rowNumber,
        ...(row.amountMissing ? { amountMissing: true as const } : {}),
        transaction: {
          id: `row-${row.rowNumber}`,
          accountId,
          date: row.date,
          type: row.type,
          amount: row.amount,
          currency,
          amountMain: Math.round(row.amount * rate.rate),
          rate: rate.rate,
          rateDate: rate.date,
          rateOverridden: false,
          payee: row.payee,
          description: row.description,
          categoryId: null,
          confirmed: false,
          excluded: false,
          importHash,
          sourceFile: fileName,
          ...(row.counterpartyAccount ? { counterpartyAccount: row.counterpartyAccount } : {}),
        },
      };
    }),
  );

  // Stable sort keeps the file's order within a day
  return { rows: previewRows.sort((a, b) => b.transaction.date.localeCompare(a.transaction.date)), errors };
};
