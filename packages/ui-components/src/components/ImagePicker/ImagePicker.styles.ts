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
  // The transparent frame keeps the row still when the dashed one appears; pulled out by its own width
  profile:
    "-m-2 flex w-auto! flex-wrap items-center gap-x-4 gap-y-3.5 rounded-2xl border-2 border-dashed border-transparent p-1.5 transition-colors md:flex-nowrap",
  profileDragging: "border-brand bg-brand-subtle",
  profileIdentity: "flex min-w-0 basis-full items-center gap-3.5 md:flex-1 md:basis-0",
  profileAvatar: "size-16",
  profileFallback: "text-xl",
  profileText: "min-w-0 flex-1",
  profileActions: "flex w-full flex-col gap-0.5 md:w-auto md:shrink-0",
  profileButtons: "flex items-center gap-1",
  profileButton: "flex-1 md:flex-none",
  // A phone has nothing to drop from
  profileHint: "hidden text-xs text-muted-foreground md:block",
  profileDrop: "shrink-0 px-2 text-sm font-semibold text-brand-text",
};
