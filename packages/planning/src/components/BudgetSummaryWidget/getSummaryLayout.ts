import type { WidgetSize } from "@flaner/shared/types";

// Heights in rem, drawn by the styles of BudgetSummaryWidget, SummaryTotals, SpendingList and SpendingDonut
const CATEGORY_HEIGHT = 2.5;
const CATEGORIES_TITLE_HEIGHT = 1.25;
/** The title with the line above it */
const CATEGORIES_HEADING_HEIGHT = 2.5;
/** The donut under the totals and the gap above it */
const DONUT_HEIGHT = 11;
const TOTALS_HEIGHT = {
  columns: { plain: 2.5, compared: 5 },
  stacked: { plain: 5.75, compared: 9.25 },
  stackedNarrow: { plain: 5.75, compared: 10.25 },
};

const BESIDE_FROM_ROWS = 3;
const DONUT_FROM_ROWS = 5;

/** Side by side, the balance above the other two, the same with each of them in a row, or the totals beside the categories */
export type TotalsForm = keyof typeof TOTALS_HEIGHT | "beside";

type SummaryLayoutInput = {
  size: WidgetSize;
  rows: number;
  contentHeight: number;
  /** Small: wide enough for income beside expenses. Large: wide enough for the categories beside the totals. */
  isWide: boolean;
  hasComparison: boolean;
  categoryCount: number;
};

/** What fits in the widget, from the most important: the totals, the comparison, the donut (large), whole rows of categories. */
export const getSummaryLayout = ({ size, rows, contentHeight, isWide, hasComparison, categoryCount }: SummaryLayoutInput) => {
  const hasDonut = size === "large" && rows >= DONUT_FROM_ROWS && categoryCount > 0;
  const countCategories = (room: number) => Math.min(categoryCount, Math.max(0, Math.floor(room / CATEGORY_HEIGHT)));

  if (size === "large" && isWide && rows >= BESIDE_FROM_ROWS && categoryCount > 0) {
    const form: TotalsForm = "beside";
    return { form, isCompared: hasComparison, hasDonut, categories: countCategories(contentHeight - CATEGORIES_TITLE_HEIGHT) };
  }

  const form: TotalsForm = size !== "small" ? "columns" : isWide ? "stacked" : "stackedNarrow";
  const { plain, compared } = TOTALS_HEIGHT[form];
  const isCompared = hasComparison && compared <= contentHeight;
  const room = contentHeight - (isCompared ? compared : plain) - (hasDonut ? DONUT_HEIGHT : 0);
  return { form, isCompared, hasDonut, categories: countCategories(room - CATEGORIES_HEADING_HEIGHT) };
};
