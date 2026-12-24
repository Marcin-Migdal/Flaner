export const widgetEditMenuStyles = {
  trigger: "-mr-2 shrink-0 text-foreground",
  // As wide as in the design, also with the longer texts of the other language
  content: "w-56 max-md:[&_[role^=menuitem]]:min-h-10",
  hiddenCheck: "invisible",
  heightRow: "flex items-center gap-1 pl-2.5 text-sm",
  heightLabel: "min-w-0 flex-1",
  heightStep: "size-8 justify-center p-0 max-md:size-10",
  remove: "text-destructive focus:bg-destructive/10 focus:text-destructive",
};
