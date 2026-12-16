import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import type { BudgetCategoryTree } from "../../api/budget";
import { SelectCategoryPicker, StaticCategoryChip, type CategoryPickerProps } from "./CategoryPicker";

const tree: BudgetCategoryTree = {
  expense: [
    {
      id: "car",
      name: "Car",
      icon: "car",
      color: 2,
      subcategories: [{ id: "fuel", name: "Fuel" }],
    },
    {
      id: "home",
      name: "Home",
      icon: "house",
      color: 4,
      subcategories: [{ id: "repairs", name: "Repairs and maintenance of the flat" }],
    },
  ],
  income: [],
};

const Row = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex w-80 items-center gap-2 border-b border-border py-1">
    <span className="w-14 shrink-0 text-xs text-muted-foreground">{title}</span>
    {children}
  </div>
);

/**
 * A list row's category chip is static markup until it is used (`StaticCategoryChip`), then the real react-select
 * (`SelectCategoryPicker`). Both closed, one above the other: they must look the same. A change to `Select`'s styles
 * that shows here as a difference needs mirroring in `CategoryPicker.styles.ts`.
 */
const SideBySide = (props: Omit<CategoryPickerProps, "tree" | "type" | "onChange" | "variant">) => (
  <div className="flex flex-col">
    <Row title="Static">
      <StaticCategoryChip tree={tree} type="expense" onChange={() => undefined} variant="inline" {...props} onActivate={() => undefined} />
    </Row>
    <Row title="Real">
      <SelectCategoryPicker tree={tree} type="expense" onChange={() => undefined} variant="inline" {...props} />
    </Row>
  </div>
);

const meta = {
  title: "Planning/CategoryPicker (static chip)",
  component: SideBySide,
  args: { value: "fuel", confirmed: true, disabled: false, selectClassName: "max-w-40", "aria-label": "Category" },
} satisfies Meta<typeof SideBySide>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Confirmed: Story = {};
export const Unconfirmed: Story = { args: { confirmed: false } };
export const CutOff: Story = { args: { value: "repairs" } };
export const Uncategorized: Story = { args: { value: null } };
export const Disabled: Story = { args: { disabled: true } };
