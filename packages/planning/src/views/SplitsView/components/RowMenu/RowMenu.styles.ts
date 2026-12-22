export const rowMenuStyles = {
  // A narrow panel has no room for "⋮": the button covers the whole row (`relative`), so a tap on the row opens the menu
  trigger:
    "size-8 text-foreground @max-2xl:absolute @max-2xl:inset-0 @max-2xl:size-auto @max-2xl:rounded-none @max-2xl:bg-transparent @max-2xl:hover:bg-foreground/5 @max-2xl:dark:hover:bg-foreground/5 @max-2xl:aria-expanded:bg-foreground/5 @max-2xl:data-[state=open]:bg-foreground/5 @max-2xl:focus-visible:ring-inset",
  icon: "@max-2xl:hidden",
  label: "max-w-72 px-2.5 py-1.5 text-xs font-semibold text-muted-foreground [overflow-wrap:anywhere]",
};
