import { cva, type VariantProps } from "@flaner/shared/utils";

export const emptyStateVariants = cva("flex flex-col items-center justify-center gap-3 text-center", {
  variants: {
    variant: {
      plain: "",
      card: "rounded-2xl border border-dashed border-border bg-surface-subtle",
    },
    size: {
      sm: "px-4 py-6",
      md: "px-6 py-10",
      // Fills a small box (a widget on Start). Narrow forms follow the nearest CSS container: 18.75rem = 300 px
      compact: "h-full gap-2 @max-[18.75rem]:gap-1.5",
    },
  },
  defaultVariants: {
    variant: "plain",
    size: "md",
  },
});

export type EmptyStateVariantsProps = VariantProps<typeof emptyStateVariants>;

const tileIcon =
  "flex size-14 items-center justify-center rounded-full bg-brand-subtle text-brand-text [&_svg:not([class*='size-'])]:size-6";
const largeTitle = "text-lg font-semibold text-foreground";
const spacedAction = "mt-1 flex flex-wrap items-center justify-center gap-2";

export const emptyStateIconVariants = cva("", {
  variants: {
    size: { sm: tileIcon, md: tileIcon, compact: "text-muted-foreground [&_svg:not([class*='size-'])]:size-5" },
  },
  defaultVariants: { size: "md" },
});

export const emptyStateTitleVariants = cva("", {
  variants: {
    size: {
      sm: largeTitle,
      md: largeTitle,
      compact: "text-sm text-balance text-foreground @max-[18.75rem]:text-xs",
    },
  },
  defaultVariants: { size: "md" },
});

export const emptyStateActionVariants = cva("", {
  variants: {
    size: {
      sm: spacedAction,
      md: spacedAction,
      // Narrow: a taller button to tap, whose label takes two lines rather than being cut
      compact:
        "max-w-full @max-[18.75rem]:[&>*]:h-auto @max-[18.75rem]:[&>*]:min-h-10 @max-[18.75rem]:[&>*]:max-w-full @max-[18.75rem]:[&>*]:leading-4 @max-[18.75rem]:[&>*]:whitespace-normal",
    },
  },
  defaultVariants: { size: "md" },
});

export const emptyStateStyles = {
  description: "max-w-sm text-sm leading-relaxed text-muted-foreground",
};
