import { cva } from "@flaner/shared/utils";

export const splitGroupHeaderStyles = {
  // Its parts are cells of the dashboard's grid (`SplitGroupDashboard.styles.ts`): title, details, "⋮"
  root: "contents",
  titleCell: "col-start-1 row-start-1 flex min-w-0 items-center gap-1",
  backButton: "-ml-1.5 shrink-0 lg:hidden",
  title: "min-w-0 truncate font-heading text-2xl font-black tracking-tight text-foreground @2xl:text-3xl",
  menuCell: "col-start-3 row-start-1 ml-1 self-center",
  details: "col-span-full row-start-2 -mt-3 flex min-w-0 flex-col gap-2 @2xl:col-span-1",
  membersRow: "flex w-fit max-w-full items-center",
  membersButton:
    "flex cursor-pointer -space-x-1.5 rounded-full p-0.5 transition-opacity select-none hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  avatar: "size-9 text-sm ring-2 ring-card",
  overflowBadge:
    "flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground ring-2 ring-card",
  avatarSkeleton: "size-9 shrink-0 rounded-full ring-2 ring-card",
  destructiveItem: "text-destructive focus:bg-destructive/10 focus:text-destructive [&_svg]:text-destructive",
};

export const splitGroupDescriptionVariants = cva(
  "cursor-pointer rounded-sm text-left text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
  { variants: { open: { true: "", false: "line-clamp-2" } } },
);
