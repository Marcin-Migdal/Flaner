export const summaryCategoryCardStyles = {
  body: "flex flex-col gap-4 pt-1",
  // Wide enough that the open menu (up to 360 px) hardly grows past it
  select: "w-full md:w-80",
  // Phone: the current month on its own row, the two changes side by side; desktop: three columns
  stats: "grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4",
  stat: "flex min-w-0 flex-col gap-1 border-t border-border-subtle pt-2.5 md:border-t-0 md:border-l md:pt-0 md:pl-4",
  currentStat: "col-span-2 md:col-span-1",
  statLabel: "text-xs font-semibold tracking-wide text-muted-foreground uppercase",
  statValue: "text-xl font-bold whitespace-nowrap text-foreground tabular-nums md:text-2xl",
  statSub: "inline-flex items-center gap-1 text-xs tabular-nums text-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0",
  good: "text-success-text",
  bad: "text-danger-text",
  chart: "h-44 md:h-56",
  caption: "text-xs tabular-nums text-muted-foreground",
  empty: "py-6 text-center text-sm text-muted-foreground",
};
