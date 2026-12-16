import { cva, type VariantProps } from "@flaner/shared/utils";

export const importResultStepStyles = {
  root: "flex flex-col gap-5 max-md:flex-1",
  hero: "flex flex-col items-center gap-2 py-4 text-center",
  heroIcon: "size-10 text-success-text",
  heroTitle: "text-lg font-semibold",
  list: "divide-y divide-border-subtle overflow-hidden rounded-xl border border-border bg-card",
  item: "flex items-center gap-3 px-3 py-2.5 text-sm sm:px-4",
  icon: "size-4",
  text: "flex min-w-0 flex-1 flex-col",
  meta: "text-xs text-muted-foreground",
  value: "font-semibold tabular-nums",
  footer: "flex flex-col-reverse gap-2 border-t border-border pt-4 max-md:mt-auto sm:flex-row sm:justify-end",
};

/** The tinted icon tile of a summary row, in the row's tone. */
export const importResultTileVariants = cva("flex size-7 shrink-0 items-center justify-center rounded-lg", {
  variants: {
    tone: {
      success: "bg-success-subtle text-success-text",
      info: "bg-info-subtle text-info-text",
      neutral: "bg-surface-subtle text-muted-foreground",
      warning: "bg-warning-subtle text-warning-text",
      danger: "bg-danger-subtle text-danger-text",
    },
  },
});

export type ImportResultTileVariantsProps = VariantProps<typeof importResultTileVariants>;
