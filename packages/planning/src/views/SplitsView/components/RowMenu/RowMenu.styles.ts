export const rowMenuStyles = {
  // A narrow panel has no room for "⋮": the button covers the whole row (`relative`), so a tap on the row opens the menu
  trigger:
    "size-8 text-foreground @max-lg:absolute @max-lg:inset-0 @max-lg:size-auto @max-lg:rounded-none @max-lg:bg-transparent @max-lg:hover:bg-foreground/5 @max-lg:dark:hover:bg-foreground/5 @max-lg:aria-expanded:bg-foreground/5 @max-lg:data-[state=open]:bg-foreground/5 @max-lg:focus-visible:ring-inset",
  icon: "@max-lg:hidden",
  label: "max-w-72 px-2.5 py-1.5 text-xs font-semibold text-muted-foreground [overflow-wrap:anywhere]",
};
