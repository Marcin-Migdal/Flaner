import { cva } from "@flaner/shared/utils";

export const schedulerPeopleListStyles = {
  section: "shrink-0 overflow-hidden rounded-2xl border bg-card shadow-raised",
  sectionTitle: "border-b bg-muted px-4 py-2.5 text-xs font-semibold text-muted-foreground",
  list: "divide-y divide-border-subtle",
  row: "flex flex-col gap-2 px-4 py-3",
  rowTop: "flex items-center gap-3",
  avatar: "size-10 shrink-0 text-xs",
  text: "flex min-w-0 flex-1 flex-col gap-1",
  name: "truncate text-sm font-semibold text-foreground",
  you: "font-normal text-muted-foreground",
  notVoting: "text-xs font-medium text-warning-text",
  chips: "flex flex-wrap gap-1",
  rowActions: "flex shrink-0 items-center gap-1",
  details: "ml-13 flex flex-col gap-2",
  detail: "flex items-center gap-2 text-sm",
  colorBar: "h-4 w-1 shrink-0 rounded-full",
  detailDate: "min-w-0 flex-1 truncate text-foreground",
};

export const schedulerVoteLabelVariants = cva("flex shrink-0 items-center gap-1 text-xs font-semibold [&_svg]:size-3.5", {
  variants: {
    vote: {
      yes: "text-vote-yes-text",
      maybe: "text-vote-maybe-text",
      no: "text-vote-no-text",
      none: "text-muted-foreground",
    },
  },
});
