import { cva } from "@flaner/shared/utils";

export const availabilitySlotBlocksStyles = {
  list: "min-h-0 flex-1 overflow-y-auto",
  top: "flex items-start gap-3",
  colorBar: "w-1 self-stretch shrink-0 rounded-full",
  dateText: "flex min-w-0 flex-1 flex-col gap-0.5",
  dateLabel: "truncate text-sm font-semibold text-foreground",
  meta: "text-xs text-muted-foreground",
  leading: "font-semibold text-success-text",
  people: "flex flex-wrap gap-2",
  person: "relative",
  avatar: "size-9 text-2xs",
  badge: "absolute -right-0.5 -bottom-0.5",
};

export const availabilitySlotBlockVariants = cva("flex flex-col gap-3 border-b border-border-subtle px-4 py-4 last:border-b-0", {
  variants: {
    isLeading: {
      true: "bg-success-subtle",
      // Every other date on its own background, so neighbours do not run together
      false: "even:bg-surface-subtle",
    },
  },
  defaultVariants: { isLeading: false },
});
