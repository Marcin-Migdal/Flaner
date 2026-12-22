export const segmentedToggleStyles = {
  root: "flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-4",
  label: "text-sm font-semibold",
  track: "flex h-10 rounded-xl bg-surface-strong p-0.5",
  // `relative` holds the visually hidden radio
  option:
    "relative flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-foreground/70 transition-colors hover:text-foreground has-checked:bg-card has-checked:font-semibold has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ring",
};
