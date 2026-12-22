export const debtPickerStyles = {
  root: "min-w-0 overflow-hidden rounded-2xl border bg-card shadow-xs",
  legend: "sr-only",
  strip:
    "border-b bg-surface-hover px-3.5 py-3 text-xs font-semibold text-muted-foreground dark:bg-surface-strong dark:text-foreground",
  // About seven rows, then the debts scroll; "Other payment" below them stays in view
  debts: "max-h-108 divide-y overflow-y-auto border-b empty:hidden",
  option:
    "relative flex min-h-15 cursor-pointer items-center gap-3 px-3.5 py-2 transition-colors hover:bg-surface-subtle has-[:checked]:bg-brand-subtle has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-inset",
  // As wide as the pair of avatars above it
  otherIcon: "flex w-14.5 shrink-0 justify-center text-foreground",
  body: "flex min-w-0 flex-1 flex-col",
  title: "truncate text-sm font-semibold text-foreground",
  meta: "truncate text-xs text-muted-foreground",
  radio:
    "size-5 shrink-0 rounded-full border border-input-border bg-card peer-checked:border-6 peer-checked:border-brand dark:bg-transparent dark:peer-checked:bg-brand-foreground",
};
