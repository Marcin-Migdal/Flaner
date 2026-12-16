export const budgetMonthSwitcherStyles = {
  root: "flex items-center gap-1",
  inline: "",
  full: "w-full justify-between [&>button]:min-w-10 [&>button]:h-10",
  compact: "ml-auto gap-0 [&>button]:h-10 [&>button]:min-w-10",
  trigger: "min-w-40 justify-center font-semibold",
  triggerCompact: "min-w-0 px-1.5",
  label: "first-letter:uppercase",
  popover: "w-64 space-y-3 p-3",
  yearRow: "flex items-center justify-between",
  year: "text-sm font-semibold tabular-nums",
  months: "grid grid-cols-3 gap-1",
  month: "capitalize",
};
