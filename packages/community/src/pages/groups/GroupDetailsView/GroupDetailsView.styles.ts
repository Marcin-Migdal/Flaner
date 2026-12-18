/**
 * Group details: the header card, then the people (and, for those who answer them, the join requests:
 * a column on the right from `desktop`, above the people on a phone).
 */
export const groupDetailsViewStyles = {
  root: "max-w-4xl mx-auto py-6 space-y-6",
  rootWide: "max-w-6xl mx-auto py-6 space-y-6",
  backButtonContainer: "flex items-center gap-4 mb-2",
  headerCard:
    "bg-card border border-border/50 rounded-3xl p-5 md:p-6 shadow-sm flex flex-col lg:flex-row gap-5 lg:gap-6 lg:items-center justify-between",
  groupInfoWrapper: "flex flex-col sm:flex-row gap-4 sm:gap-6 items-start sm:items-center flex-1 min-w-0",
  avatar:
    "shrink-0 size-20 sm:size-24 rounded-2xl bg-gradient-to-br from-brand/20 to-brand/5 flex items-center justify-center text-brand-text font-bold text-2xl sm:text-3xl shadow-inner border border-brand/10 overflow-hidden",
  avatarFallback: "rounded-none bg-transparent",
  infoContent: "flex-1 min-w-0 w-full flex flex-col gap-1.5",
  title: "text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight [overflow-wrap:anywhere]",
  // Long descriptions are clipped; the full text is in the native tooltip
  description: "line-clamp-3 sm:line-clamp-2 [overflow-wrap:anywhere] text-muted-foreground text-sm leading-relaxed max-w-2xl",
  badgeList: "flex flex-wrap items-center gap-1.5 sm:gap-2 mt-1",
  badge:
    "flex items-center gap-1.5 px-2.5 py-0.5 bg-muted/60 rounded-full border border-border/40 text-xs font-semibold text-muted-foreground [&_svg]:size-3.5",
  roleBadge: "flex items-center px-2.5 py-0.5 bg-brand-subtle text-brand-text rounded-full border border-brand/20 text-xs font-semibold",
  actionButtonsWrapper: "flex w-full items-center gap-2 lg:w-auto shrink-0",
  actionButton: "flex-1 lg:flex-none",
  copyButton: "shrink-0 max-lg:order-1",
  moreButton: "shrink-0 max-lg:order-2",
  contentWithRequests: "grid grid-cols-1 items-start gap-6 desktop:grid-cols-[minmax(0,1fr)_minmax(0,21rem)]",
  requestsColumn: "desktop:order-last",
};
