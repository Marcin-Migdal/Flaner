import {
  IMPORT_DATE_FORMATS,
  type ImportColumnRole,
  type ImportDateFormat,
  type ImportDecimalSeparator,
  type ImportTemplate,
} from "../../../api/budget";
import { collapseSpaces, parseCurrency, parseDate } from "../statementParser/fields";
import type { StatementRow } from "../types";

/** Why a column mapping can't read a file: no single date column, no amount (one column or a debit and credit pair), no payee or description, or more than one currency, counterparty account or account number column. */
export type ImportColumnsError = "date" | "amount" | "text" | "currency" | "counterpartyAccount" | "account";

/**
 * A template's identity (names are unique case-insensitively): its option in the import Settings and its rows'
 * "bank account", which keys the remembered Flaner account of the template's files.
 */
export const importTemplateKey = (name: string) => `template:${name.trim().toLowerCase()}`;

const sameName = (a: string, b: string) => importTemplateKey(a) === importTemplateKey(b);

/** The template that reads a file with this header row: the latest saved one when several match, else `null`. */
export const findImportTemplate = (templates: ImportTemplate[], header: string[]): ImportTemplate | null =>
  [...templates]
    .reverse()
    .find(
      (template) =>
        template.header.length === header.length && template.header.every((name, index) => name === header[index]?.trim()),
    ) ?? null;

/** The templates with `template` saved: one of the same name (case-insensitively) is replaced in place, else it is added last. */
export const withImportTemplate = (templates: ImportTemplate[], template: ImportTemplate): ImportTemplate[] =>
  templates.some((saved) => sameName(saved.name, template.name))
    ? templates.map((saved) => (sameName(saved.name, template.name) ? template : saved))
    : [...templates, template];

/** Whether a mapping can read rows; `null` when it can. */
export const validateImportColumns = (columns: ImportColumnRole[]): ImportColumnsError | null => {
  const count = (role: ImportColumnRole) => columns.filter((column) => column === role).length;
  if (count("date") !== 1) return "date";
  const isSigned = count("amount") === 1 && count("debit") === 0 && count("credit") === 0;
  const isPair = count("amount") === 0 && count("debit") === 1 && count("credit") === 1;
  if (!isSigned && !isPair) return "amount";
  if (count("payee") === 0 && count("description") === 0) return "text";
  if (count("currency") > 1) return "currency";
  if (count("counterpartyAccount") > 1) return "counterpartyAccount";
  if (count("account") > 1) return "account";
  return null;
};

// Each format as its field order and separator; day and month may have one digit, a trailing time is ignored
const DATE_LAYOUTS: Record<ImportDateFormat, { order: ("Y" | "M" | "D")[]; separator: string }> = {
  "YYYY-MM-DD": { order: ["Y", "M", "D"], separator: "-" },
  "DD.MM.YYYY": { order: ["D", "M", "Y"], separator: "." },
  "DD-MM-YYYY": { order: ["D", "M", "Y"], separator: "-" },
  "DD/MM/YYYY": { order: ["D", "M", "Y"], separator: "/" },
  "MM/DD/YYYY": { order: ["M", "D", "Y"], separator: "/" },
  "YYYY/MM/DD": { order: ["Y", "M", "D"], separator: "/" },
  "YYYY.MM.DD": { order: ["Y", "M", "D"], separator: "." },
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");

/** A date written in `format` as `YYYY-MM-DD`, or `null` when it isn't one (or doesn't exist). */
const parseTemplateDate = (value: string, format: ImportDateFormat): string | null => {
  const { order, separator } = DATE_LAYOUTS[format];
  const parts = order.map((part) => (part === "Y" ? "(\\d{4})" : "(\\d{1,2})"));
  const match = new RegExp(`^${parts.join(escape(separator))}(?:[ T].*)?$`).exec(value);
  if (!match) return null;
  const field = (part: "Y" | "M" | "D") => match[order.indexOf(part) + 1].padStart(2, "0");
  return parseDate(`${field("Y")}-${field("M")}-${field("D")}`);
};

/**
 * A signed amount in minor units written with `separator` as the decimal mark, or `null`. Thousands may be grouped
 * by spaces, apostrophes or the other mark (only in groups of three digits); a Unicode minus counts as a minus; a
 * currency code or sign around the amount is ignored.
 */
const parseTemplateAmount = (value: string, separator: ImportDecimalSeparator): number | null => {
  const thousands = escape(separator === "," ? "." : ",");
  // A currency code or sign written with the amount ("-12,50 PLN", "zł 12,50", "-€4") is dropped
  const compact = value.replace(/[\p{L}\p{Sc}\s']/gu, "")
    .replace(/\u2212/g, "-");
  const match = new RegExp(`^([-+]?)(\\d{1,3}(?:${thousands}\\d{3})+|\\d+)(?:${escape(separator)}(\\d{1,2}))?$`).exec(compact);
  if (!match) return null;
  const [, sign, units, fraction = ""] = match;
  const minor = Number(units.replace(/\D/g, "")) * 100 + Number(fraction.padEnd(2, "0"));
  return sign === "-" ? -minor : minor;
};

/**
 * Up to `count` rows that show the most columns filled: the first row, then each next row that fills a column still
 * empty in those picked (a credit after debits), then the next rows in file order. Returned in file order.
 */
export const pickSampleRows = (rows: string[][], count: number): string[][] => {
  const picked = new Set<number>();
  const filled = new Set<number>();
  const take = (index: number) => {
    picked.add(index);
    rows[index].forEach((value, column) => value.trim() && filled.add(column));
  };
  rows.forEach((row, index) => {
    if (picked.size === 0 || (picked.size < count && row.some((value, column) => value.trim() && !filled.has(column)))) {
      take(index);
    }
  });
  for (let index = 0; picked.size < Math.min(count, rows.length); index += 1) picked.add(index);
  return [...picked].sort((a, b) => a - b).map((index) => rows[index]);
};

/**
 * Rows (after the header) whose one signed amount column is empty: such a file keeps expenses and income in separate
 * columns, so it needs a debit and credit pair. `0` without a single amount column.
 */
export const countEmptyAmounts = (columns: ImportColumnRole[], records: string[][]): number => {
  const amountColumns = columns.flatMap((role, index) => (role === "amount" ? [index] : []));
  if (amountColumns.length !== 1) return 0;
  const [column] = amountColumns;
  return records.slice(1).filter((record) => record.length > column && !record[column].trim()).length;
};
/**
 * The date format that reads every non-empty value (e.g. a column's first rows), or `null` when none or several
 * formats do (`01.02.2026` fits both DD.MM.YYYY and MM.DD.YYYY: the user picks).
 */
export const detectDateFormat = (values: string[]): ImportDateFormat | null => {
  const filled = values.map((value) => value.trim()).filter(Boolean);
  if (filled.length === 0) return null;
  const fits = IMPORT_DATE_FORMATS.filter((format) =>
    filled.every((value) => parseTemplateDate(value, format) !== null),
  );
  return fits.length === 1 ? fits[0] : null;
};

/**
 * The decimal separator of amounts like `-35.00` or `1 234,56`: the mark before the last one or two digits; `null`
 * when no value has one or the values disagree.
 */
export const detectDecimalSeparator = (values: string[]): ImportDecimalSeparator | null => {
  const marks = new Set(
    values.flatMap((value): ImportDecimalSeparator[] => {
      const match = /([.,])\d{1,2}\s*\D*$/.exec(value.trim());
      return match ? [match[1] === "." ? "." : ","] : [];
    }),
  );
  return marks.size === 1 ? [...marks][0] : null;
};
/**
 * Reads every record after the header through the template: one signed amount column (negative: expense), or a
 * debit / credit pair where at most one is filled and non-zero (its sign is ignored); no amount (or zero) reads the
 * row as an expense marked `amountMissing`. Several payee or description
 * columns are joined; an empty payee falls back to the description. A row belongs to the account number in its
 * account column, else to the template (`importTemplateKey`). A row that fails is reported and the rest read.
 */
export const parseTemplateRows = (template: ImportTemplate, records: string[][]): StatementRow[] => {
  const { columns, dateFormat, decimalSeparator } = template;
  const fileAccount = importTemplateKey(template.name);
  const indexesOf = (role: ImportColumnRole) =>
    columns.flatMap((column, index) => (column === role ? [index] : []));
  const [date, amount, debit, credit, currency, counterparty, account] = (
    ["date", "amount", "debit", "credit", "currency", "counterpartyAccount", "account"] as const
  ).map((role) => indexesOf(role)[0]);
  const payees = indexesOf("payee");
  const descriptions = indexesOf("description");
  // The transaction type names a row only when it has no payee or description (a fee, a card repayment), as in the
  // Millennium parser
  const kinds = indexesOf("kind");

  return records.slice(1).map((record, index): StatementRow => {
    // Record i is line i + 1 of the file
    const rowNumber = index + 2;
    if (record.length < columns.length) return { status: "error", rowNumber, reason: "columns" };
    const cell = (column: number | undefined) => (column === undefined ? "" : record[column].trim());
    const joined = (indexes: number[]) => collapseSpaces(indexes.map(cell).filter(Boolean).join(" "));

    const parsedDate = parseTemplateDate(cell(date), dateFormat);
    if (!parsedDate) return { status: "error", rowNumber, reason: "date" };

    // Empty counts as zero; a row with no amount (or a zero), e.g. a card fee, is read without one, for the user to
    // type in the preview, as in the Millennium parser
    let signed: number | null;
    if (amount !== undefined) {
      signed = cell(amount) ? parseTemplateAmount(cell(amount), decimalSeparator) : 0;
    } else {
      // At most one side holds the amount
      const out = cell(debit) ? parseTemplateAmount(cell(debit), decimalSeparator) : 0;
      const into = cell(credit) ? parseTemplateAmount(cell(credit), decimalSeparator) : 0;
      signed = out === null || into === null || (out && into) ? null : out ? -Math.abs(out) : Math.abs(into);
    }
    if (signed === null) return { status: "error", rowNumber, reason: "amount" };

    const parsedCurrency = parseCurrency(cell(currency).toUpperCase());
    if (parsedCurrency === undefined) return { status: "error", rowNumber, reason: "currency" };

    const payee = joined(payees);
    const description = joined(descriptions);
    return {
      status: "ok",
      rowNumber,
      // The row's own account number as written, as the bank parsers keep it; none: the template's one account
      fileAccount: cell(account) || fileAccount,
      date: parsedDate,
      type: signed > 0 ? "income" : "expense",
      amount: Math.abs(signed),
      ...(signed === 0 ? { amountMissing: true as const } : {}),
      currency: parsedCurrency,
      // As in the Millennium parser: the payee, else the description, else the transaction type; the description then
      // moves up and the type takes its place
      payee: payee || description || joined(kinds),
      description: payee ? description : description ? joined(kinds) : "",
      // As the bank parsers store it: spaces dropped (rules and recurring suggestions match on it)
      counterpartyAccount: cell(counterparty).replace(/\s/g, "") || null,
      balanceAfter: null,
      pending: false,
      sourceText: [...payees, ...descriptions].map(cell).filter(Boolean).join(" "),
    };
  });
};
