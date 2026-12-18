export const notificationContentStyles = {
  leading: "relative shrink-0",
  avatar: "size-10",
  // Dark disc with the type icon, cut out of the row by a ring
  badge: "absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-foreground text-background ring-2 ring-card [&_svg]:size-3",
  body: "flex min-w-0 flex-1 flex-col gap-0.5",
  text: "text-sm leading-snug text-foreground",
  name: "inline-block max-w-full truncate align-bottom font-semibold",
  time: "text-xs text-muted-foreground",
};
