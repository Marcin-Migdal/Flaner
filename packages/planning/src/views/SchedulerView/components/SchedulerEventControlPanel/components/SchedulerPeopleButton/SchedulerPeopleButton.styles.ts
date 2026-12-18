import { cva } from "@flaner/shared/utils";

export const schedulerPeopleButtonStyles = {
  avatars: "flex shrink-0 -space-x-2",
  avatar: "size-7 text-4xs ring-2 ring-card",
  count: "shrink-0 font-medium text-foreground",
  notVoting: "flex min-w-0 items-center gap-1 truncate font-medium text-warning-text",
  notVotingIcon: "size-3.5 shrink-0",
  chevron: "size-4 shrink-0 text-muted-foreground",
  chevronEnd: "ml-auto size-4 shrink-0 text-muted-foreground",
};

export const schedulerPeopleButtonVariants = cva(
  "flex h-10 cursor-pointer items-center gap-3 rounded-full border border-border bg-card py-1 pr-3 pl-1.5 text-sm transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  {
    variants: {
      fullWidth: {
        true: "w-full",
        false: "max-w-full",
      },
    },
    defaultVariants: { fullWidth: false },
  },
);
