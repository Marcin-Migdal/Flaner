import { cn, cva } from "@flaner/shared/utils";

const linkStates =
  "hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

// The frame Start draws is the CSS container `widget`; 18.75rem = 300 px at the default font size
export const nextEventStyles = {
  root: cn(
    "grid h-full grid-cols-[auto_minmax(0,1fr)] content-center gap-x-3.5 overflow-hidden rounded-lg",
    linkStates,
    "@max-[18.75rem]/widget:gap-x-2 @max-[18.75rem]/widget:gap-y-1",
  ),
  date: "row-span-2 self-center @max-[18.75rem]/widget:row-span-1",
  name: cn(
    "line-clamp-2 self-end text-base leading-5 font-semibold text-foreground break-normal [overflow-wrap:anywhere]",
    "@max-[18.75rem]/widget:self-center @max-[18.75rem]/widget:text-sm @max-[18.75rem]/widget:leading-5",
  ),
  // "Sat · 5 people / in 9 days"; narrow: "Sat / in 9 days · 5 people", where people that do not fit wrap out of sight
  meta: "flex max-h-8 flex-wrap overflow-hidden text-xs text-muted-foreground @max-[18.75rem]/widget:col-span-2",
  when: "min-w-0 truncate",
  lineBreak: "h-0 basis-full @max-[18.75rem]/widget:order-1",
};

export const nextPeopleVariants = cva("whitespace-pre", {
  variants: {
    isUnderWay: {
      true: "@max-[18.75rem]/widget:hidden",
      false: "@max-[18.75rem]/widget:order-3",
    },
  },
});

export const nextLeftVariants = cva("font-semibold @max-[18.75rem]/widget:order-2", {
  variants: {
    isUnderWay: {
      true: "text-success-text",
      false: "text-brand-text",
    },
  },
});
