import { describe, expect, it } from "vitest";
import type { ImportTemplate } from "../../../api/budget";
import {
  countEmptyAmounts,
  detectDateFormat,
  detectDecimalSeparator,
  pickSampleRows,
  findImportTemplate,
  parseTemplateRows,
  importTemplateKey,
  validateImportColumns,
  withImportTemplate,
} from "./importTemplate";

const template = (overrides: Partial<ImportTemplate> = {}): ImportTemplate => ({
  name: "Pekao",
  header: ["Date", "Amount", "Payee", "Title"],
  columns: ["date", "amount", "payee", "description"],
  dateFormat: "YYYY-MM-DD",
  decimalSeparator: ",",
  ...overrides,
});

const read = (overrides: Partial<ImportTemplate>, ...rows: string[][]) => {
  const used = template(overrides);
  return parseTemplateRows(used, [used.header, ...rows]);
};

describe("parseTemplateRows", () => {
  it("reads a signed amount column: negative is an expense, positive an income", () => {
    expect(read({}, ["2026-11-03", "-1 234,56", "Shop", "Groceries"], ["2026-11-04", "2500,00", "Employer", "Salary"])).toEqual([
      {
        status: "ok",
        rowNumber: 2,
        fileAccount: importTemplateKey("Pekao"),
        date: "2026-11-03",
        type: "expense",
        amount: 123456,
        currency: null,
        payee: "Shop",
        description: "Groceries",
        counterpartyAccount: null,
        balanceAfter: null,
        pending: false,
        sourceText: "Shop Groceries",
      },
      expect.objectContaining({ rowNumber: 3, type: "income", amount: 250000, payee: "Employer" }),
    ]);
  });

  it("reads a debit / credit pair: the filled (non-zero) column gives the amount and type, none: no amount", () => {
    const rows = read(
      { header: ["Date", "Out", "In", "Payee"], columns: ["date", "debit", "credit", "payee"] },
      ["2026-11-03", "12,50", "", "Shop"],
      ["2026-11-04", "0,00", "-30,00", "Friend"],
      ["2026-11-05", "", "", "Nothing"],
      ["2026-11-06", "1,00", "2,00", "Both"],
    );

    expect(rows).toEqual([
      expect.objectContaining({ status: "ok", type: "expense", amount: 1250 }),
      expect.objectContaining({ status: "ok", type: "income", amount: 3000 }),
      expect.objectContaining({ status: "ok", rowNumber: 4, type: "expense", amount: 0, amountMissing: true }),
      { status: "error", rowNumber: 5, reason: "amount" },
    ]);
  });

  it.each([
    ["YYYY-MM-DD", "2026-11-03"],
    ["DD.MM.YYYY", "03.11.2026"],
    ["DD-MM-YYYY", "3-11-2026"],
    ["DD/MM/YYYY", "03/11/2026"],
    ["MM/DD/YYYY", "11/03/2026"],
    ["YYYY/MM/DD", "2026/11/03"],
    ["YYYY.MM.DD", "2026.11.03 14:22:05"],
  ] as const)("reads dates written as %s", (dateFormat, value) => {
    expect(read({ dateFormat }, [value, "-1,00", "Shop", ""])[0]).toMatchObject({ status: "ok", date: "2026-11-03" });
  });

  it("rejects a date in another format or one that doesn't exist", () => {
    expect(read({ dateFormat: "DD.MM.YYYY" }, ["2026-11-03", "-1,00", "Shop", ""], ["31.11.2026", "-1,00", "Shop", ""])).toEqual([
      { status: "error", rowNumber: 2, reason: "date" },
      { status: "error", rowNumber: 3, reason: "date" },
    ]);
  });

  it("reads amounts with a dot decimal separator and comma thousands", () => {
    expect(read({ decimalSeparator: "." }, ["2026-11-03", "-1,234.5", "Shop", ""])[0]).toMatchObject({ amount: 123450 });
  });

  it("reads amounts with a comma decimal separator and dot or no-break-space thousands, and a Unicode minus", () => {
    expect(
      read({}, ["2026-11-03", "−1.234,56", "Shop", ""], ["2026-11-03", "+1 000", "Shop", ""]).map((row) =>
        row.status === "ok" ? [row.type, row.amount] : row.reason,
      ),
    ).toEqual([
      ["expense", 123456],
      ["income", 100000],
    ]);
  });

  it("ignores a currency code or sign written next to the amount", () => {
    expect(
      read({}, ["2026-11-03", "-12,50 PLN", "Shop", ""], ["2026-11-03", "zł 3,00", "Shop", ""], ["2026-11-03", "-€4", "Shop", ""]).map(
        (row) => (row.status === "ok" ? [row.type, row.amount] : row.reason),
      ),
    ).toEqual([
      ["expense", 1250],
      ["income", 300],
      ["expense", 400],
    ]);
  });

  it("rejects an amount written with the other decimal separator or text", () => {
    expect(read({}, ["2026-11-03", "-1.50", "Shop", ""], ["2026-11-03", "abc", "Shop", ""])).toEqual([
      { status: "error", rowNumber: 2, reason: "amount" },
      { status: "error", rowNumber: 3, reason: "amount" },
    ]);
  });

  it("reads a row with an empty or zero amount without one, for the preview to ask for it", () => {
    expect(read({}, ["2026-11-03", "", "Fee", ""], ["2026-11-03", "0,00", "Fee", ""])).toEqual([
      expect.objectContaining({ status: "ok", rowNumber: 2, type: "expense", amount: 0, amountMissing: true }),
      expect.objectContaining({ status: "ok", rowNumber: 3, type: "expense", amount: 0, amountMissing: true }),
    ]);
  });

  it("reads a per-row currency, empty meaning the fallback", () => {
    const rows = read(
      { header: ["Date", "Amount", "Payee", "Cur"], columns: ["date", "amount", "payee", "currency"] },
      ["2026-11-03", "-1,00", "Shop", "eur"],
      ["2026-11-03", "-1,00", "Shop", ""],
      ["2026-11-03", "-1,00", "Shop", "euro"],
    );

    expect(rows).toEqual([
      expect.objectContaining({ currency: "EUR" }),
      expect.objectContaining({ currency: null }),
      { status: "error", rowNumber: 4, reason: "currency" },
    ]);
  });

  it("joins several payee or description columns; an empty payee falls back to the description", () => {
    const rows = read(
      {
        header: ["Date", "Amount", "Name", "Address", "Title", "Ref", "Id"],
        columns: ["date", "amount", "payee", "payee", "description", "description", "ignore"],
      },
      ["2026-11-03", "-1,00", "Shop  ", " Main St", "Order", "42", "x"],
      ["2026-11-03", "-1,00", "", "", "Card fee", "", "x"],
    );

    expect(rows).toEqual([
      expect.objectContaining({ payee: "Shop Main St", description: "Order 42" }),
      expect.objectContaining({ payee: "Card fee", description: "" }),
    ]);
  });

  it("reports a row with too few columns and keeps reading the rest", () => {
    expect(read({}, ["2026-11-03", "-1,00"], ["2026-11-04", "-2,00", "Shop", ""])).toEqual([
      { status: "error", rowNumber: 2, reason: "columns" },
      expect.objectContaining({ status: "ok", rowNumber: 3 }),
    ]);
  });
});

describe("validateImportColumns", () => {
  it.each([
    [["date", "amount", "payee"], null],
    [["date", "debit", "credit", "description", "currency"], null],
    [["ignore", "amount", "payee"], "date"],
    [["date", "date", "amount", "payee"], "date"],
    [["date", "payee"], "amount"],
    [["date", "debit", "payee"], "amount"],
    [["date", "amount", "debit", "credit", "payee"], "amount"],
    [["date", "amount", "amount", "payee"], "amount"],
    [["date", "amount", "currency"], "text"],
    [["date", "amount", "payee", "currency", "currency"], "currency"],
  ] as const)("%j → %s", (columns, error) => {
    expect(validateImportColumns([...columns])).toBe(error);
  });
});

describe("findImportTemplate", () => {
  it("recognizes a file by its header (trimmed), the latest saved template first", () => {
    const older = template({ name: "Old" });
    const newer = template({ name: "New" });
    const other = template({ name: "Other", header: ["A", "B"] });

    expect(findImportTemplate([older, other, newer], [" Date", "Amount ", "Payee", "Title"])).toBe(newer);
    expect(findImportTemplate([older], ["Date", "Amount", "Payee"])).toBeNull();
  });
});

describe("withImportTemplate", () => {
  it("adds a template under a new name and replaces the one of the same name, case-insensitively", () => {
    const first = template({ name: "Pekao" });
    const second = template({ name: "Santander" });
    const edited = template({ name: "pekao ", dateFormat: "DD.MM.YYYY" });

    expect(withImportTemplate([first], second)).toEqual([first, second]);
    expect(withImportTemplate([first, second], edited)).toEqual([edited, second]);
  });
});

describe("detectDateFormat", () => {
  it("finds the one format that reads every value", () => {
    expect(detectDateFormat(["2026-11-23", "2026-11-21"])).toBe("YYYY-MM-DD");
    expect(detectDateFormat(["23.11.2026", "", "1.12.2026"])).toBe("DD.MM.YYYY");
  });

  it("leaves it to the user when several formats or none fit", () => {
    // 01/02 and 03/04 read both as day/month and as month/day
    expect(detectDateFormat(["01/02/2026", "03/04/2026"])).toBeNull();
    expect(detectDateFormat(["yesterday"])).toBeNull();
    expect(detectDateFormat([])).toBeNull();
  });
});

describe("detectDecimalSeparator", () => {
  it("reads the mark before the last one or two digits", () => {
    expect(detectDecimalSeparator(["-35.00", "", "1914.47"])).toBe(".");
    expect(detectDecimalSeparator(["-12,50", "1 234,5 PLN"])).toBe(",");
  });

  it("leaves it to the user when no value shows it or the values disagree", () => {
    expect(detectDecimalSeparator(["1,234", "500"])).toBeNull();
    expect(detectDecimalSeparator(["-35.00", "-12,50"])).toBeNull();
  });
});

describe("pickSampleRows", () => {
  it("prefers rows that fill columns the first ones leave empty, kept in file order", () => {
    const rows = [
      ["2026-11-28", "-584.81", ""],
      ["2026-11-27", "-31.08", ""],
      ["2026-11-15", "", "3474.70"],
      ["2026-11-14", "-12.00", ""],
    ];
    expect(pickSampleRows(rows, 3)).toEqual([rows[0], rows[1], rows[2]]);
    expect(pickSampleRows(rows, 2)).toEqual([rows[0], rows[2]]);
  });

  it("returns every row of a short file", () => {
    expect(pickSampleRows([["a"]], 3)).toEqual([["a"]]);
    expect(pickSampleRows([], 3)).toEqual([]);
  });
});

describe("countEmptyAmounts", () => {
  const records = [["Date", "Debit", "Credit"], ["2026-11-28", "-584.81", ""], ["2026-11-15", "", "3474.70"]];

  it("counts the rows with an empty amount when one column is the signed amount", () => {
    expect(countEmptyAmounts(["date", "amount", "ignore"], records)).toBe(1);
  });

  it("is 0 for a debit and credit pair or no amount column", () => {
    expect(countEmptyAmounts(["date", "debit", "credit"], records)).toBe(0);
    expect(countEmptyAmounts(["date", "ignore", "ignore"], records)).toBe(0);
  });
});

describe("parseTemplateRows: counterparty account number", () => {
  it("stores the counterparty account without spaces, as the bank parsers do, and checks there is one such column", () => {
    const records = [
      ["Data", "Kwota", "Kontrahent", "Na konto"],
      ["2026-11-02", "-452.62", "Usługi Łąka", "36 67 1583 1618"],
      ["2026-11-03", "-10.00", "Kiosk", ""],
    ];
    const [first, second] = parseTemplateRows(
      {
        name: "Konto",
        header: records[0],
        columns: ["date", "amount", "payee", "counterpartyAccount"],
        dateFormat: "YYYY-MM-DD",
        decimalSeparator: ".",
      },
      records,
    );
    expect(first).toMatchObject({ status: "ok", counterpartyAccount: "366715831618" });
    expect(second).toMatchObject({ status: "ok", counterpartyAccount: null });
    expect(validateImportColumns(["date", "amount", "payee", "counterpartyAccount", "counterpartyAccount"])).toBe(
      "counterpartyAccount",
    );
  });
});

describe("parseTemplateRows: account number (#334)", () => {
  it("gives each row the account number of its account column, as written; an empty one falls back to the template", () => {
    const rows = read(
      { header: ["Account", "Date", "Amount", "Payee"], columns: ["account", "date", "amount", "payee"] },
      [" PL34 0215 8418 9694 ", "2026-11-03", "-12,50", "Shop"],
      ["4246 xxxx xxxx 1234", "2026-11-04", "-5,00", "Kiosk"],
      ["", "2026-11-05", "100,00", "Friend"],
    );

    expect(rows.map((row) => row.status === "ok" && row.fileAccount)).toEqual([
      "PL34 0215 8418 9694",
      "4246 xxxx xxxx 1234",
      importTemplateKey("Pekao"),
    ]);
  });

  it("allows at most one account column", () => {
    expect(validateImportColumns(["account", "date", "amount", "payee"])).toBeNull();
    expect(validateImportColumns(["account", "date", "amount", "payee", "account"])).toBe("account");
  });
});

describe("parseTemplateRows: transaction type", () => {
  it("falls back as the Millennium parser does: payee, else description, else transaction type", () => {
    const records = [
      ["Data", "Kwota", "Kontrahent", "Rodzaj", "Opis"],
      ["2026-11-25", "-18.98", "", "WCZEŚN.SPŁ.KARTY:", ""],
      ["2026-11-24", "-86.09", "Żółta Kawiarnia", "PRZELEW", "Kawa"],
      ["2026-11-23", "-50.13", "", "ZAKUP KARTĄ", "STACJA DELTA 63 POZNAN"],
    ];
    const [repayment, transfer, card] = parseTemplateRows(
      {
        name: "Konto",
        header: records[0],
        columns: ["date", "amount", "payee", "kind", "description"],
        dateFormat: "YYYY-MM-DD",
        decimalSeparator: ".",
      },
      records,
    );
    expect(repayment).toMatchObject({ status: "ok", payee: "WCZEŚN.SPŁ.KARTY:", description: "" });
    expect(transfer).toMatchObject({ status: "ok", payee: "Żółta Kawiarnia", description: "Kawa" });
    // No payee: the description names it and the type becomes its description
    expect(card).toMatchObject({ status: "ok", payee: "STACJA DELTA 63 POZNAN", description: "ZAKUP KARTĄ" });
  });
});