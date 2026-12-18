export const groupFormFieldsStyles = {
  root: "flex flex-col gap-4",
  // The desktop two-box picker, kept low so the form fits a sheet
  picker:
    "[&_[role=button]]:h-24! [&_[role=button]]:min-h-24! [&_[role=button]]:p-2! [&_[role=button]]:gap-0.5 [&_[role=button]_svg]:size-5! [&_[role=button]_svg]:mb-0.5! [&_[data-slot=attachment]]:h-24! [&_[data-slot=attachment]]:min-h-24! [&_[data-slot=attachment]]:p-2! [&_[data-slot=attachment-media]]:h-14! [&_[data-slot=attachment-media]]:w-14!",
  visibility: "flex flex-col gap-2 border-0 p-0",
  visibilityLegend: "mb-2 text-sm font-medium text-foreground",
  tile:
    "flex cursor-pointer items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50 has-[:checked]:border-brand has-[:checked]:bg-brand-subtle has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
  tileIcon: "size-5 shrink-0 text-muted-foreground",
  tileIconChecked: "text-brand-text",
  tileBody: "flex min-w-0 flex-1 flex-col",
  tileTitle: "text-sm font-semibold text-foreground",
  tileDesc: "text-xs text-muted-foreground",
  tileCheck: "size-4 shrink-0 text-brand-text",
};
