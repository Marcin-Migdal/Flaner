import { cva } from "@flaner/shared/utils";

export const splitGroupDashboardStyles = {
  root: "@container relative flex h-full w-full flex-col overflow-hidden rounded-3xl border border-border bg-card/60 dark:border-border-subtle",
  // Two steps: from `@lg` (a laptop) the rows and tabs are the desktop ones; from `@2xl` the actions fit next to the title.
  // Columns: title | actions (wide panel) | "⋮". On a narrow panel everything below the title takes the full width
  scrollArea:
    "grid min-h-0 flex-1 auto-rows-max grid-cols-[minmax(0,1fr)_auto_auto] gap-y-4 overflow-y-auto p-3 @2xl:gap-y-5 @2xl:p-5",
  section: "col-span-full min-w-0",
  tabs: "col-span-full min-w-0 gap-4 @2xl:gap-5",
  tabsBar: "flex flex-wrap items-center justify-between gap-4 @lg:flex-nowrap",
  tabsList: "grid w-full grid-cols-3 rounded-xl group-data-horizontal/tabs:h-10 @lg:max-w-96",
  tabsTrigger: "rounded-lg",
  // Stays mounted, so the search and filters survive a look at another tab
  expenses: "data-[state=inactive]:hidden",
};

export const simplifySwitchVariants = cva("ml-auto", {
  variants: {
    // A narrow panel shows the switch only over the balances it changes
    onBalancesTab: { true: "", false: "@max-lg:hidden" },
  },
});
