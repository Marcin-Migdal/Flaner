import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../../../public/locales/en/planning.json";
import type { ImportResult } from "../../types";
import { ImportResultStep } from "./ImportResultStep";

const i18n = createTestI18n({ en: { planning: en } });

const result = (overrides: Partial<ImportResult> = {}): ImportResult => ({
  imported: [{ accountName: "Main", count: 26 }],
  recurring: 0,
  skipped: 0,
  duplicates: 0,
  pending: [],
  errors: [],
  unconfirmed: 0,
  newestMonth: "2026-10",
  ...overrides,
});

const renderStep = (value: ImportResult) =>
  renderWithProviders(<ImportResultStep result={value} onOpenMonth={vi.fn()} onClose={vi.fn()} />, {
    i18nInstance: i18n,
  });

const summaryItem = (label: string) =>
  within(screen.getByRole("list", { name: "Import summary" }))
    .getByText(label)
    .closest("li");

describe("ImportResultStep", () => {
  it("counts the imported rows in one line, with each Flaner account's count, and the skipped bank accounts' rows", () => {
    renderStep(
      result({
        imported: [
          { accountName: "Main", count: 20 },
          { accountName: "Savings", count: 4 },
        ],
        skipped: 6,
      }),
    );

    expect(screen.getByText("24 transactions imported")).toBeInTheDocument();
    expect(summaryItem("Imported")).toHaveTextContent("Main 20 · Savings 4");
    expect(summaryItem("Imported")).toHaveTextContent(/24$/);
    expect(summaryItem("Rows of skipped bank accounts")).toHaveTextContent("6");
  });

  it("leaves an account with nothing imported out of the Imported meta", () => {
    renderStep(
      result({
        imported: [
          { accountName: "Main", count: 1 },
          { accountName: "Savings", count: 0 },
        ],
      }),
    );

    expect(summaryItem("Imported")).toHaveTextContent("Main 1");
    expect(summaryItem("Imported")).not.toHaveTextContent("Savings");
  });

  it("leaves the skipped line out when no bank account was skipped", () => {
    renderStep(result());

    expect(screen.queryByText("Rows of skipped bank accounts")).not.toBeInTheDocument();
  });

  it("counts the recurring transactions added, only when there are any", () => {
    const { unmount } = renderStep(result({ recurring: 2 }));
    expect(summaryItem("Recurring transactions added")).toHaveTextContent("2");
    unmount();

    renderStep(result());
    expect(screen.queryByText("Recurring transactions added")).not.toBeInTheDocument();
  });

  it("explains the duplicates, the pending holds by payee and the first error row", () => {
    renderStep(
      result({
        duplicates: 2,
        pending: ["Uber", "Starbucks", "Uber"],
        errors: [
          { status: "error", rowNumber: 14, reason: "amount" },
          { status: "error", rowNumber: 20, reason: "date" },
        ],
      }),
    );

    expect(summaryItem("Duplicates skipped")).toHaveTextContent("already in Transactions");
    expect(summaryItem("Pending card holds (not imported)")).toHaveTextContent(
      "Uber, Starbucks · posted ones come with a later statement",
    );
    expect(summaryItem("Pending card holds (not imported)")).toHaveTextContent(/3$/);
    expect(summaryItem("Rows with errors")).toHaveTextContent("Row 14: unreadable amount");
    expect(summaryItem("Rows with errors")).toHaveTextContent(/2$/);
  });

  it("leaves the explanation out of a row with nothing in it", () => {
    renderStep(result());

    expect(screen.queryByText("already in Transactions")).not.toBeInTheDocument();
    expect(screen.queryByText(/posted ones come with a later statement/)).not.toBeInTheDocument();
  });
});
