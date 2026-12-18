/**
 * "Manage group": a 500px side sheet on desktop, a bottom sheet on a phone; tabs Group / People / Permissions,
 * each with its own scrolling body and, where it saves, a save bar at the bottom.
 */
export const manageGroupSheetStyles = {
  content:
    "gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:w-125 data-[side=right]:sm:max-w-125 data-[side=bottom]:max-h-[calc(100dvh-40px)] data-[side=bottom]:rounded-t-3xl",
  header: "shrink-0 px-5 py-4",
  title: "pr-8 text-xl font-bold font-heading",
  tabs: "min-h-0 flex-1 gap-0",
  tabsList: "mx-5 mt-4 h-10! w-auto shrink-0",
  // Every tab stays mounted (forceMount), so a draft survives switching tabs; the inactive ones are only hidden
  tabContent: "flex min-h-0 flex-col data-[state=inactive]:hidden",
  form: "flex min-h-0 flex-1 flex-col",
  body: "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4",
  danger: "border-t pt-4",
  deleteButton: "w-full border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive",
  footer: "flex shrink-0 justify-end gap-2 border-t px-5 py-3",
};
