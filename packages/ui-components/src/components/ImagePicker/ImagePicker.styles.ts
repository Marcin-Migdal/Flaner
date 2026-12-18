export const imagePickerStyles = {
  row: "flex w-full items-center gap-3.5 rounded-2xl transition-colors",
  rowDragging: "bg-brand-subtle ring-2 ring-brand",
  rowTile:
    "flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-brand/15 text-xl font-bold text-brand-text",
  rowPhoto: "size-full object-cover",
  // The text takes the whole line once a photo adds its actions, which then go under it
  rowBody: "flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5",
  rowText: "flex min-w-0 flex-1 flex-col",
  rowTextWithPhoto: "basis-full",
  rowDescription: "text-xs text-muted-foreground",
  // Drawn 32px high; the pseudo-element makes the touch target 40px
  rowButton: "relative after:absolute after:inset-x-0 after:-inset-y-1",
  rowActions: "flex shrink-0 items-center gap-1",
};
