export const categoryPickerStyles = {
  option: "flex items-center gap-2 min-w-0",
  subOption: "pl-6",
  icon: "size-4 shrink-0",
  label: "truncate",
  suggestion: "ml-auto shrink-0",
  inline: "flex min-w-0 items-center gap-1",
  // A 22 px tile; unconfirmed it is the confirm button, marked by a "?" at its corner
  inlineIcon:
    "relative flex size-5.5 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 enabled:cursor-pointer enabled:hover:bg-current/20 disabled:opacity-60 [&_svg]:size-3.5",
  unconfirmedMark: "absolute -top-1.5 -right-1 text-3xs leading-none font-extrabold text-warning-text",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  inlineSelect: "min-w-0",
  chipControl:
    "flex min-h-7 cursor-pointer items-center rounded-lg border border-transparent text-sm text-muted-foreground hover:bg-muted",
  chipValue: "flex min-w-0 items-center px-1.5",
  chipIndicators: "pr-1 [&_svg]:size-3.5",
};