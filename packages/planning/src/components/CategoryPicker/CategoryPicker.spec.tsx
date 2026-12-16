import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import type { BudgetCategoryTree } from "../../api/budget";
import { CategoryPicker } from "./CategoryPicker";
import { uncategorizedOptionId } from "./uncategorizedOptionId";

const i18n = createTestI18n({
  en: {
    planning: {
      budget: {
        categoryPicker: {
          placeholder: "Choose a category",
          noResults: "No categories",
          confirm: "Confirm category {{category}}",
          suggested: "Rule suggestion",
          expand: "Show the subcategories of {{category}}",
          collapse: "Hide the subcategories of {{category}}",
          selected: "{{category}}, selected",
          guidance: "Enter chooses a subcategory or opens and closes a category",
          types: { expense: "Expenses", income: "Income" },
        },
        transactionFilters: { uncategorized: "Uncategorized" },
      },
    },
  },
});

const tree: BudgetCategoryTree = {
  expense: [
    {
      id: "shopping",
      name: "Shopping",
      icon: "shopping-bag",
      color: 1,
      subcategories: [
        { id: "groceries", name: "Groceries" },
        { id: "clothing", name: "Clothing" },
      ],
    },
    { id: "car", name: "Car", icon: "car", color: 2, subcategories: [{ id: "fuel", name: "Fuel" }] },
  ],
  income: [{ id: "salary", name: "Salary", icon: "wallet", color: 3, subcategories: [] }],
};

const renderPicker = (props: Partial<Parameters<typeof CategoryPicker>[0]> = {}) => {
  const onChange = vi.fn();
  renderWithProviders(
    <CategoryPicker tree={tree} type="expense" value={null} onChange={onChange} label="Category" {...props} />,
    { i18nInstance: i18n },
  );
  return { onChange };
};

describe("CategoryPicker", () => {
  it("marks the rule's suggestion in the list", async () => {
    const user = userEvent.setup();
    renderPicker({ suggestedId: "fuel" });

    await user.click(screen.getByLabelText("Category"));

    // The suggestion's category opens by itself; the others stay collapsed
    expect(screen.getByRole("option", { name: /Fuel/ })).toHaveTextContent("Rule suggestion");
    expect(screen.queryByRole("option", { name: "Groceries" })).not.toBeInTheDocument();
  });

  it("offers the given type's categories collapsed, each opening its subcategories", async () => {
    const user = userEvent.setup();
    renderPicker();

    await user.click(screen.getByLabelText("Category"));

    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Shopping", "Car"]);
    expect(screen.queryByRole("option", { name: "Salary" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show the subcategories of Shopping" }));
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Shopping",
      "Groceries",
      "Clothing",
      "Car",
    ]);
    await user.click(screen.getByRole("button", { name: "Hide the subcategories of Shopping" }));
    expect(screen.queryByRole("option", { name: "Groceries" })).not.toBeInTheDocument();
  });

  it("searches names, a category's name also finding its subcategories", async () => {
    const user = userEvent.setup();
    const { onChange } = renderPicker();

    await user.type(screen.getByLabelText("Category"), "shop");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Shopping",
      "Groceries",
      "Clothing",
    ]);

    await user.click(screen.getByRole("option", { name: "Groceries" }));
    expect(onChange).toHaveBeenCalledWith("groceries");
  });

  it("shows the chosen subcategory with its category", () => {
    renderPicker({ value: "fuel" });

    expect(screen.getByText("Car / Fuel")).toBeInTheDocument();
  });

  it("shows the placeholder for no category or an unknown one", () => {
    renderPicker({ value: "deleted" });

    expect(screen.getByText("Choose a category")).toBeInTheDocument();
  });

  describe("subcategoriesOnly", () => {
    const options = () => screen.getAllByRole("option").map((option) => option.textContent);

    it("opens and closes a category with subcategories on a click instead of choosing it", async () => {
      const user = userEvent.setup();
      const { onChange } = renderPicker({ subcategoriesOnly: true });

      await user.click(screen.getByLabelText("Category"));
      expect(screen.queryByRole("option")).not.toBeInTheDocument();
      const shopping = screen.getByRole("button", { name: "Show the subcategories of Shopping" });
      expect(shopping).toHaveAttribute("aria-expanded", "false");

      await user.click(shopping);
      expect(options()).toEqual(["Groceries", "Clothing"]);
      const opened = screen.getByRole("button", { name: "Hide the subcategories of Shopping" });
      expect(opened).toHaveAttribute("aria-expanded", "true");
      await user.click(opened);
      expect(screen.queryByRole("option")).not.toBeInTheDocument();
      expect(onChange).not.toHaveBeenCalled();
    });

    it("works with the keyboard: Enter opens the category, the arrows reach its subcategories", async () => {
      const user = userEvent.setup();
      const { onChange } = renderPicker({ subcategoriesOnly: true });

      await user.click(screen.getByLabelText("Category"));
      await user.keyboard("{Enter}");
      expect(onChange).not.toHaveBeenCalled();
      await user.keyboard("{ArrowDown}");
      // The screen reader follows the focus into the opened category
      expect(screen.getByLabelText("Category")).toHaveAttribute(
        "aria-activedescendant",
        screen.getByRole("option", { name: "Groceries" }).id,
      );
      await user.keyboard("{Enter}");

      expect(onChange).toHaveBeenCalledExactlyOnceWith("groceries");
      expect(screen.queryByRole("option")).not.toBeInTheDocument();
    });

    it("never tells a screen reader that a category can be chosen", async () => {
      const user = userEvent.setup();
      renderPicker({ subcategoriesOnly: true });

      await user.click(screen.getByLabelText("Category"));

      expect(screen.getByText("Enter chooses a subcategory or opens and closes a category")).toBeInTheDocument();
      expect(screen.queryByText(/press Enter to select/)).not.toBeInTheDocument();
    });

    it("lets Tab leave the list from a category", async () => {
      const user = userEvent.setup();
      const { onChange } = renderPicker({ subcategoriesOnly: true });

      await user.click(screen.getByLabelText("Category"));
      await user.tab();

      expect(screen.getByLabelText("Category")).not.toHaveFocus();
      expect(onChange).not.toHaveBeenCalled();
    });

    it("finds only what can be chosen, under its category's name", async () => {
      const user = userEvent.setup();
      const { onChange } = renderPicker({ subcategoriesOnly: true });

      await user.type(screen.getByLabelText("Category"), "shop");
      expect(options()).toEqual(["Shopping / Groceries", "Shopping / Clothing"]);
      expect(screen.queryByRole("button", { name: /Shopping/ })).not.toBeInTheDocument();

      await user.keyboard("{Enter}");
      expect(onChange).toHaveBeenCalledWith("groceries");
    });

    it("still offers a category without subcategories", async () => {
      const user = userEvent.setup();
      const { onChange } = renderPicker({ subcategoriesOnly: true, type: "income" });

      await user.click(screen.getByLabelText("Category"));
      await user.click(screen.getByRole("option", { name: "Salary" }));

      expect(onChange).toHaveBeenCalledWith("salary");
    });

    it("shows a whole category set before, opened on its subcategories", async () => {
      const user = userEvent.setup();
      renderPicker({ subcategoriesOnly: true, value: "shopping" });

      expect(screen.getByText("Shopping")).toBeInTheDocument();
      await user.click(screen.getByLabelText("Category"));

      expect(options()).toEqual(["Groceries", "Clothing"]);
    });
  });

  describe("both types", () => {
    const options = () => screen.getAllByRole("option").map((option) => option.textContent);

    it("offers expenses and income under their headings, each with Uncategorized", async () => {
      const user = userEvent.setup();
      const { onChange } = renderPicker({ type: "all", clearable: false, value: "fuel" });

      await user.click(screen.getByLabelText("Category"));
      expect(screen.getByText("Expenses")).toBeInTheDocument();
      expect(screen.getByText("Income")).toBeInTheDocument();
      expect(options()).toEqual(["Shopping", "Car", "Fuel", "Uncategorized", "Salary", "Uncategorized"]);

      await user.click(screen.getAllByRole("option", { name: "Uncategorized" })[1]);
      expect(onChange).toHaveBeenCalledExactlyOnceWith(uncategorizedOptionId("income"));
    });

    it("chooses a whole category, found by search with the keyboard", async () => {
      const user = userEvent.setup();
      const { onChange } = renderPicker({ type: "all", clearable: false });

      await user.type(screen.getByLabelText("Category"), "sal{Enter}");

      expect(onChange).toHaveBeenCalledExactlyOnceWith("salary");
    });

    it("opens and closes a category with the right and left arrows", async () => {
      const user = userEvent.setup();
      const { onChange } = renderPicker({ type: "all", clearable: false });

      await user.click(screen.getByLabelText("Category"));
      await user.keyboard("{ArrowRight}");
      expect(options()).toContain("Groceries");
      await user.keyboard("{ArrowLeft}");
      expect(options()).not.toContain("Groceries");

      await user.keyboard("{ArrowRight}{ArrowDown}{Enter}");
      expect(onChange).toHaveBeenCalledExactlyOnceWith("groceries");
    });

    it("says which category a found subcategory is in", async () => {
      const user = userEvent.setup();
      renderPicker({ type: "all", clearable: false });

      await user.type(screen.getByLabelText("Category"), "groc");

      expect(options()).toEqual(["Shopping / Groceries"]);
    });

    it("shows a chosen Uncategorized", () => {
      renderPicker({ type: "all", clearable: false, value: uncategorizedOptionId("expense") });

      expect(screen.getByText("Uncategorized")).toBeInTheDocument();
    });
  });

  describe("inline", () => {
    const renderInline = (props: Partial<Parameters<typeof CategoryPicker>[0]> = {}) => {
      const onChange = vi.fn();
      const onConfirm = vi.fn();
      renderWithProviders(
        <CategoryPicker
          tree={tree}
          type="expense"
          value="fuel"
          onChange={onChange}
          onConfirm={onConfirm}
          variant="inline"
          aria-label="Category of Orlen"
          {...props}
        />,
        { i18nInstance: i18n },
      );
      return { onChange, onConfirm };
    };
    const renderInlineIn = () =>
      renderWithProviders(
        <CategoryPicker tree={tree} type="expense" value="fuel" onChange={vi.fn()} variant="inline" aria-label="Category of Orlen" />,
        { i18nInstance: i18n },
      );

    it("marks an unconfirmed category with ? and confirms it on an icon click", async () => {
      const user = userEvent.setup();
      const { onConfirm, onChange } = renderInline({ confirmed: false });

      expect(screen.getByText("?")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Confirm category Fuel" }));

      expect(onConfirm).toHaveBeenCalledTimes(1);
      expect(onChange).not.toHaveBeenCalled();
    });

    it("shows no ? and nothing to confirm on a confirmed category or Uncategorized", () => {
      renderInline({ confirmed: true });
      expect(screen.queryByText("?")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Confirm category/ })).not.toBeInTheDocument();
    });

    it("opens the searchable list on a click on the name", async () => {
      const user = userEvent.setup();
      const { onChange, onConfirm } = renderInline({ confirmed: false });

      await user.click(screen.getByText("Car / Fuel"));
      await user.type(screen.getByLabelText("Category of Orlen"), "groc");
      await user.click(screen.getByRole("option", { name: "Groceries" }));

      expect(onChange).toHaveBeenCalledWith("groceries");
      expect(onConfirm).not.toHaveBeenCalled();
    });
  
    it("is a static chip with the same combobox until it is used", () => {
      const { container } = renderInlineIn();

      expect(screen.getByRole("combobox", { name: "Category of Orlen" })).toHaveAttribute("aria-expanded", "false");
      expect(screen.getByText("Car / Fuel")).toBeInTheDocument();
      expect(container.querySelector(".react-select__control")).toBeNull();
    });

    it("mounts the real picker on keyboard focus and searches what is typed", async () => {
      const user = userEvent.setup();
      const { onChange } = renderInline();

      await user.tab();
      const combobox = screen.getByRole("combobox", { name: "Category of Orlen" });
      expect(combobox).toHaveFocus();
      expect(combobox).toHaveAttribute("aria-expanded", "false");
      await user.keyboard("groc");
      await user.keyboard("{Enter}");

      expect(onChange).toHaveBeenCalledWith("groceries");
    });

    it("opens the list at once when the chip is pressed", async () => {
      const user = userEvent.setup();
      renderInline();

      await user.click(screen.getByText("Car / Fuel"));

      expect(screen.getByRole("combobox", { name: "Category of Orlen" })).toHaveFocus();
      expect(screen.getByRole("option", { name: "Fuel" })).toBeInTheDocument();
    });

    it("cannot be used while disabled", async () => {
      const user = userEvent.setup();
      renderInline({ disabled: true });

      await user.click(screen.getByText("Car / Fuel"));

      expect(screen.getByRole("combobox", { name: "Category of Orlen" })).toBeDisabled();
      expect(screen.queryByRole("option")).not.toBeInTheDocument();
    });
  });
});
