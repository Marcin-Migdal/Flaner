import { cva } from "@flaner/shared/utils";

// The row height and the gaps are repeated in utils/arrangement, which works out the height left for the content
export const dashboardGridVariants = cva("grid auto-rows-[5rem]", {
  variants: {
    mode: {
      desktop: "grid-cols-6 gap-4",
      phone: "grid-cols-2 gap-3",
      single: "grid-cols-1 gap-3",
    },
  },
});

export const dashboardGridStyles = {
  root: "relative",
  cells: "pointer-events-none absolute inset-0",
  // The page scrolls to them after a carried widget: past the edit bar, and on a phone past the shell's header too
  cell: "scroll-mt-40 scroll-mb-4 rounded-2xl border border-dashed border-border md:scroll-mt-20",
};
