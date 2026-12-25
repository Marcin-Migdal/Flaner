import { cva } from "@flaner/shared/utils";

export const invitationListStyles = {
  // The list scrolls when the caller limits the height (e.g. `max-h-96`); the strip stays
  root: "flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-card shadow-xs",
  strip: "flex min-h-11 shrink-0 items-center justify-between gap-2 border-b bg-surface-subtle px-4 py-1.5",
  label: "min-w-0 truncate text-xs font-semibold text-muted-foreground",
  list: "min-h-0 divide-y overflow-y-auto",
  link: "min-w-0 rounded-lg hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  leading: "shrink-0",
  body: "flex min-w-0 flex-1 flex-col",
  title: "flex min-w-0 gap-1 text-sm font-semibold text-foreground",
  amount: "shrink-0 whitespace-nowrap",
  name: "truncate text-sm font-semibold text-foreground",
  meta: "truncate text-xs text-muted-foreground",
  accept: "bg-brand-subtle text-brand-text hover:bg-brand-subtle hover:text-brand-text hover:brightness-95",
};

/** Fixed heights in rem (`h-12`, `h-24` below), so that a widget can work out how many whole rows fit */
export const INVITATION_ROW_HEIGHT = { compact: 3, stacked: 6 };

export const invitationRowVariants = cva("flex", {
  variants: {
    layout: {
      list: "items-center gap-3 px-4 py-3",
      compact: "h-12 items-center gap-2",
      stacked: "h-24 flex-col justify-center gap-1.5",
    },
  },
});

/** Who and what about: beside the actions, or above them */
export const invitationTextVariants = cva("flex min-w-0 items-center gap-3", {
  variants: {
    layout: {
      list: "flex-1",
      compact: "h-full flex-1",
      stacked: "",
    },
  },
});

export const invitationActionsVariants = cva("flex shrink-0 items-center gap-2", {
  variants: {
    layout: {
      list: "",
      compact: "gap-1 [&>[data-size=md]]:h-9",
      stacked: "[&>button]:h-10 [&>button]:w-auto [&>button]:flex-1",
    },
  },
});
