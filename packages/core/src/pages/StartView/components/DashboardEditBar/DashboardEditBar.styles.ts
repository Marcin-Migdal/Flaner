export const dashboardEditBarStyles = {
  // Full width of the page (its paddings are in ShellLayout); on a phone it stops under the shell's own sticky header
  root: "sticky top-14 z-20 -mx-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-border bg-background px-2.5 py-2.5 outline-none sm:-mx-4 sm:px-4 md:top-0 md:-mx-6 md:px-6",
  undoText: "max-md:sr-only",
  // Under the buttons on a phone, between them on a desktop
  hint: "text-xs text-muted-foreground max-md:order-last max-md:w-full md:min-w-0 md:flex-1 md:text-center md:text-sm",
  hintMouse: "pointer-coarse:hidden",
  hintTouch: "not-pointer-coarse:hidden",
  done: "max-md:ml-auto",
};
