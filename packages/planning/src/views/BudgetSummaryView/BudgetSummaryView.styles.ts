export const budgetSummaryViewStyles = {
  // w-full: in the shell's flex column, auto margins would otherwise size the page to its content
  root: "w-full max-w-6xl mx-auto space-y-4 py-1 md:space-y-6 md:py-4",
  // Phone: full width tabs under the title
  tabsList: "w-full md:w-fit",
  tab: "space-y-4 pt-1 md:pt-2",
  rangeBar: "flex items-center gap-3",
  rangeLabel: "shrink-0 text-sm font-semibold tabular-nums",
  // Phone: the rest of the row, so "Ostatnie 12 miesięcy" fits
  rangeSelect: "min-w-0 flex-1 md:w-56 md:flex-none",
  // Desktop: the main block 1.6fr next to a side column; phone: stacked
  // minmax(0, …): a long payee (Recurring) truncates instead of widening its column
  // Two rows on desktop, the spending card's only as tall as its content: the bars follow right under it
  grid: "grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]",
  side: "flex min-w-0 flex-col gap-4 lg:row-span-2",
};
