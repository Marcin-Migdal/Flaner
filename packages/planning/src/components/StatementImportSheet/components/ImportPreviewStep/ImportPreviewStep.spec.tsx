import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createElement, useState, type ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import en from "../../../../../public/locales/en/planning.json";
import type { BudgetCategoryTree } from "../../../../api/budget";
import type { ImportPreviewRow } from "../../../../utils/statementImport";
import { ImportPreviewStep } from "./ImportPreviewStep";

const i18n = createTestI18n({ en: { planning: en } });

// Counts each row's renders: the category picker renders exactly when its row does
const pickerRenders = vi.hoisted(() => new Map<string, number>());
vi.mock("../../../CategoryPicker", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../CategoryPicker")>();
  return {
    ...actual,
    CategoryPicker: (props: ComponentProps<typeof actual.CategoryPicker>) => {
      const name = props["aria-label"] ?? "";
      pickerRenders.set(name, (pickerRenders.get(name) ?? 0) + 1);
      return createElement(actual.CategoryPicker, props);
    },
  };
});

const categories: BudgetCategoryTree = {
  expense: [
    { id: "food", name: "Food", icon: "utensils", color: 1, subcategories: [] },
    { id: "home", name: "Home", icon: "house", color: 2, subcategories: [] },
  ],
  income: [],
};

const row = (id: string, payee: string, rowNumber: number): ImportPreviewRow => ({
  rowNumber,
  status: "new",
  transaction: {
    id,
    accountId: "main",
    date: "2026-11-10",
    type: "expense",
    amount: 1000,
    currency: "PLN",
    amountMain: 1000,
    rate: 1,
    rateDate: "2026-11-10",
    rateOverridden: false,
    payee,
    description: "",
    categoryId: null,
    confirmed: false,
    excluded: false,
  },
});

const Harness = () => {
  const [rows, setRows] = useState([row("a", "Lidl", 1), row("b", "Ikea", 2)]);
  const [selected, setSelected] = useState(new Set(["a", "b"]));
  return (
    <ImportPreviewStep
      rows={rows}
      errors={[]}
      selected={selected}
      categories={categories}
      accounts={[]}
      mainCurrency="PLN"
      onToggle={(id, checked) =>
        setSelected((ids) => new Set(checked ? [...ids, id] : [...ids].filter((item) => item !== id)))
      }
      recurringPatterns={new Map()}
      recurringOn={new Set()}
      onToggleRecurring={vi.fn()}
      onUpdate={(id, patch) =>
        setRows((current) =>
          current.map((item) =>
            item.transaction.id === id ? { ...item, transaction: { ...item.transaction, ...patch } } : item,
          ),
        )
      }
      splitActions={{ onSplitOff: vi.fn(), onEditSplitOff: vi.fn(), onRemoveSplitOff: vi.fn() }}
      suggestCategory={() => null}
      onSetCategory={vi.fn()}
      onConfirmCategories={vi.fn()}
      onBack={vi.fn()}
      onImport={vi.fn()}
      isImporting={false}
      importDisabled={false}
    />
  );
};

const category = (payee: string) => screen.getByRole("combobox", { name: `Category of ${payee}` });

describe("ImportPreviewStep keyboard", () => {
  it("sets categories row by row: type, Enter, Tab to the next row's category", async () => {
    const events = userEvent.setup();
    renderWithProviders(<Harness />, { i18nInstance: i18n });

    expect(category("Lidl")).toHaveFocus();
    await events.keyboard("foo{Enter}");
    await events.tab();
    expect(category("Ikea")).toHaveFocus();
    await events.keyboard("hom{Enter}");
    expect(screen.getByText("Food")).toBeInTheDocument();
    expect(screen.getByText("Home")).toBeInTheDocument();

    await events.tab({ shift: true });
    expect(category("Lidl")).toHaveFocus();
  });

  it("reaches the row's other controls with the arrows, a text field only from its ends", async () => {
    const events = userEvent.setup();
    renderWithProviders(<Harness />, { i18nInstance: i18n });

    await events.keyboard("{ArrowRight}");
    const amount = screen.getByRole("textbox", { name: "Amount of Lidl" });
    expect(amount).toHaveFocus();
    await events.keyboard("{Home}{ArrowRight}");
    expect(amount).toHaveFocus();
    await events.keyboard("{Home}{ArrowLeft}{ArrowLeft}{ArrowLeft}{Home}{ArrowLeft}");
    expect(screen.getByRole("checkbox", { name: "Import Lidl" })).toHaveFocus();
  });

  it("leaves the rows with Tab after the last category", async () => {
    const events = userEvent.setup();
    renderWithProviders(<Harness />, { i18nInstance: i18n });

    await events.tab();
    await events.tab();
    expect(screen.getByRole("textbox", { name: "Amount of Ikea" })).toHaveFocus();
  });
});

describe("ImportPreviewStep filters", () => {
  const filters = () => screen.getAllByRole("tab").map((tab) => tab.textContent);

  it("shows only the filters with rows, and keeps the open one when its last row leaves it", async () => {
    const events = userEvent.setup();
    renderWithProviders(<Harness />, { i18nInstance: i18n });
    expect(filters()).toEqual(["All2", "New2"]);

    await events.click(screen.getByRole("checkbox", { name: "Import Lidl" }));
    expect(filters()).toEqual(["All2", "New2", "Not selected1"]);

    await events.click(screen.getByRole("tab", { name: /Not selected/ }));
    await events.click(screen.getByRole("checkbox", { name: "Import Lidl" }));
    expect(filters()).toEqual(["All2", "New2", "Not selected0"]);
    expect(screen.getByText("No rows to show.")).toBeInTheDocument();

    await events.click(screen.getByRole("tab", { name: /All/ }));
    expect(filters()).toEqual(["All2", "New2"]);
  });
});

describe("ImportPreviewStep rendering (#355)", () => {
  beforeEach(() => pickerRenders.clear());
  const rows = [row("a", "Lidl", 1), row("b", "Ikea", 2), row("c", "Zara", 3)];

  // Holds what the wizard holds, with new callbacks every render as the wizard passes them
  const StatefulHarness = () => {
    const [current, setCurrent] = useState(rows);
    const [selected, setSelected] = useState(new Set(["a", "b", "c"]));
    return (
      <ImportPreviewStep
        rows={current}
        errors={[]}
        selected={selected}
        categories={categories}
        accounts={[]}
        mainCurrency="PLN"
        onToggle={(id, checked) =>
          setSelected((ids) => {
            const next = new Set(ids);
            if (checked) next.add(id);
            else next.delete(id);
            return next;
          })
        }
        recurringPatterns={new Map()}
        recurringOn={new Set()}
        onToggleRecurring={() => undefined}
        onUpdate={(id, patch) =>
          setCurrent((items) =>
            items.map((item) => (item.transaction.id === id ? { ...item, transaction: { ...item.transaction, ...patch } } : item)),
          )
        }
        splitActions={{ onSplitOff: () => undefined, onEditSplitOff: () => undefined, onRemoveSplitOff: () => undefined }}
        suggestCategory={() => null}
        onSetCategory={() => undefined}
        onConfirmCategories={() => undefined}
        onBack={() => undefined}
        onImport={() => undefined}
        isImporting={false}
        importDisabled={false}
      />
    );
  };
  const rendered = () => [...pickerRenders].filter(([, count]) => count > 0).map(([name]) => name);

  it("re-renders only the row a checkbox, an amount commit or an expand changes", async () => {
    const events = userEvent.setup();
    renderWithProviders(<StatefulHarness />, { i18nInstance: i18n });

    pickerRenders.clear();
    await events.click(screen.getByRole("checkbox", { name: "Import Ikea" }));
    expect(screen.getByRole("checkbox", { name: "Import Ikea" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Import 2 transactions" })).toBeInTheDocument();
    expect(rendered()).toEqual([]);

    pickerRenders.clear();
    const amount = screen.getByRole("textbox", { name: "Amount of Zara" });
    await events.clear(amount);
    await events.type(amount, "4{Enter}");
    expect(screen.getByRole("textbox", { name: "Amount of Zara" })).toHaveValue("4.00");
    expect(rendered()).toEqual(["Category of Zara"]);

    pickerRenders.clear();
    await events.click(screen.getByRole("button", { name: "Details of Lidl" }));
    expect(screen.getByRole("button", { name: "Details of Lidl" })).toHaveAttribute("aria-expanded", "true");
    expect(rendered()).toEqual(["Category of Lidl"]);
  });
});
