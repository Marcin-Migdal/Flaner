export const categoryPickerStyles = {
  option: "flex items-center gap-2 min-w-0",
  subOption: "pl-6",
  icon: "size-4 shrink-0",
  label: "truncate",
  suggestion: "ml-auto shrink-0",
  inline: "flex min-w-0 items-center gap-2",
  inlineIcon:
    "relative flex size-8 shrink-0 items-center justify-center rounded-md border border-current/40 bg-current/10 enabled:cursor-pointer enabled:hover:bg-current/20 disabled:opacity-60",
  unconfirmedMark:
    "absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-warning text-3xs font-bold text-warning-foreground",
  uncategorizedIcon: "border-dashed text-muted-foreground",
  inlineSelect: "min-w-0 flex-1",
};
