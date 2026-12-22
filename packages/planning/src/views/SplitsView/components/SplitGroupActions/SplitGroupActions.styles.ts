import { cva } from "@flaner/shared/utils";

/**
 * A cell of the dashboard's grid: under the balance card as two equal buttons on a phone,
 * beside the title on a wide panel (there "Add expense" stands last, next to "⋮").
 */
export const splitGroupActionsVariants = cva(
  "col-span-full grid grid-cols-2 gap-2 @2xl:row-start-1 @2xl:ml-4 @2xl:flex @2xl:flex-row-reverse @2xl:self-center",
  {
    variants: {
      besideMenu: {
        true: "@2xl:col-[2]",
        false: "@2xl:col-[2/-1]",
      },
    },
  },
);
