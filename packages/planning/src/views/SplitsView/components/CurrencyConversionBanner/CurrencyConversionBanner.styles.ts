export const currencyConversionBannerStyles = {
  root: "flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs @2xl:flex-row @2xl:items-center",
  iconWrapper: "flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-subtle @max-2xl:hidden",
  icon: "size-5 text-brand-text",
  body: "flex min-w-0 flex-1 flex-col",
  title: "text-sm font-semibold text-foreground",
  description: "text-xs text-muted-foreground",
  action: "shrink-0",
  confirmContent: "flex flex-col gap-3 pt-1 text-sm",
  confirmIntro: "text-sm text-muted-foreground leading-relaxed",
  warningBox: "rounded-xl border border-warning/40 bg-warning/10 p-3.5 flex items-start gap-3 text-start",
  warningIcon: "size-5 shrink-0 text-warning-text mt-0.5",
  warningBody: "flex-1 min-w-0 flex flex-col gap-1",
  warningTitle: "text-sm font-semibold text-warning-text",
  warningDesc: "text-xs text-warning-text/90 leading-relaxed",
  historyNote: "text-xs text-muted-foreground leading-relaxed",
};

