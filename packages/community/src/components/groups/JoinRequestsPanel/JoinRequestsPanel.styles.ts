export const joinRequestsPanelStyles = {
  root: "flex min-w-0 flex-col gap-4",
  header: "flex min-h-10 items-center justify-between gap-4",
  title: "text-xl font-bold font-heading",
  // Desktop: a column as tall as a short people list, scrolling past 600px; phone: as tall as its rows
  list: "desktop:min-h-115 desktop:max-h-150",
  empty: "rounded-2xl border bg-card shadow-xs desktop:min-h-115",
  showAll: "w-full rounded-none py-3",
};
