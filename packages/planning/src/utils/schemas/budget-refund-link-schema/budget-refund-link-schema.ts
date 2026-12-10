import * as z from "zod";
import { toMinorUnits } from "@flaner/shared/utils";
import { getBudgetAmountSchema } from "../budget-transaction-schema";

/**
 * The Link a refund dialog: the picked refund and the refund split-off's amount in the purchase's currency, up to
 * `room` (minor units: the purchase's rest, `whole` = the purchase itself, which may be refunded in full) or below it
 * (the split-off the refund is carved out of).
 */
export const getBudgetRefundLinkSchema = (t: (key: string) => string, room: number, whole = false) =>
  z.object({
    refundId: z.string({ message: t("budget.validation.refundRequired") }).min(1, t("budget.validation.refundRequired")),
    amount: getBudgetAmountSchema(t).refine(
      (amount) => (whole ? toMinorUnits(amount) <= room : toMinorUnits(amount) < room),
      t("budget.validation.refundTooLarge"),
    ),
  });

export type BudgetRefundLinkFormData = z.infer<ReturnType<typeof getBudgetRefundLinkSchema>>;
