export const planMissingLimitBannersStyles = {
  root: "flex flex-col gap-2",
  banner: "border-warning/40 bg-warning-subtle [&>svg]:text-warning-text",
  // The title wraps: a long payee would cut off the month
  title: "line-clamp-none",
  actions: "mt-1 flex flex-wrap gap-2",
};
