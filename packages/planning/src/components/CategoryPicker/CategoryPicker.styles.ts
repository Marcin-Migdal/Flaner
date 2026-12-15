export const categoryPickerStyles = {
  option: "flex items-center gap-2 min-w-0",
  subOption: "pl-6",
  icon: "size-4 shrink-0",
  label: "truncate",
  // react-select lays its (invisible) search input over the value: lifted above it, the name gets the hover its
  // tooltip opens on; a click still reaches the control
  valueLabel: "relative z-10 truncate",
  trailing: "ml-auto flex shrink-0 items-center gap-1",
  expand:
    "-my-1 flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground",
  expandIcon: "size-4 transition-transform",
  expandIconOpen: "rotate-180",
  inline: "flex min-w-0 items-center gap-1",
  // A 22 px tile; unconfirmed it is the confirm button, marked by a "?" at its corner
  inlineIcon:
    "relative flex size-5.5 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 enabled:cursor-pointer enabled:hover:bg-current/20 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60 [&_svg]:size-3.5",
  unconfirmedMark: "absolute -top-1.5 -right-1 text-3xs leading-none font-extrabold text-warning-text",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  inlineSelect: "min-w-0",
  chipControl:
    "flex min-h-7 cursor-pointer items-center rounded-lg border border-transparent text-sm text-muted-foreground hover:bg-muted focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/50",
  chipValue: "flex min-w-0 items-center px-1.5 whitespace-nowrap",
  chipIndicators: "pr-1 [&_svg]:size-3.5",
};