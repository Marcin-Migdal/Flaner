export const recurringRuleDialogStyles = {
  // Phone: a fixed height, so switching "new" / "existing" does not resize the sheet
  content: "sm:max-w-lg max-sm:h-[70dvh] max-sm:grid-rows-[auto_1fr]",
  titleLine: "flex items-center gap-2",
  // The body fills a phone sheet of fixed height, so the footer stays at its bottom
  form: "flex flex-col",
  body: "flex flex-1 flex-col gap-5 pb-4",
  modeTabs: "w-full",
  frequencyTabs: "w-full",
  frequencyTabsList: "grid w-full grid-cols-3",
  modeTabsList: "grid w-full grid-cols-2",
  grid: "grid grid-cols-1 sm:grid-cols-2 gap-4",
  weekdays: "space-y-1.5",
  weekdaysLabel: "text-sm font-medium",
  weekdayButtons: "grid grid-cols-7 gap-1",
  weekdayButton: "px-0 capitalize",
  error: "text-xs text-danger-text",
  preview: "rounded-md border bg-card px-3 py-2 text-sm",
  previewRule: "font-medium first-letter:uppercase",
  previewNext: "text-xs text-muted-foreground",
};
