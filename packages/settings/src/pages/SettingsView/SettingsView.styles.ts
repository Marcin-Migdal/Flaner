export const settingsViewStyles = {
  // The bottom padding keeps the last panel clear of the phone's fixed bar
  root: "mx-auto w-full max-w-4xl space-y-6 px-1 py-1 pb-20 md:space-y-7 md:px-6 md:py-2",
  section: "grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-6",
  sectionHeader: "md:col-span-1 md:pt-3",
  sectionTitle: "text-lg font-bold text-foreground",
  sectionDesc: "mt-1 text-xs text-muted-foreground",
  panel: "min-w-0 md:col-span-2",
  separator: "hidden md:block",
  rows: "divide-y divide-border",
  row: "p-4",
  photoRow: "space-y-3 p-4",
  identity: "min-w-0",
  identityName: "truncate text-base font-semibold text-foreground",
  identityEmail: "truncate text-sm text-muted-foreground",
  accountRow: "flex items-center justify-between gap-4 px-4 py-3",
  accountLabel: "text-sm font-semibold",
  // The shell's main clips its overflow, so `sticky` has nothing to stick to: fixed on a phone, in the page on desktop
  bar: "fixed inset-x-0 bottom-0 z-20 flex items-center gap-2 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:pb-3 md:rounded-2xl md:border md:shadow-overlay",
  barTitle: "min-w-0 flex-1 text-sm font-medium",
};
