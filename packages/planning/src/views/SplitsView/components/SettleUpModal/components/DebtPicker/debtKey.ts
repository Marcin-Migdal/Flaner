import type { Debt } from "../../../../../../utils/debtSimplification";

/** The picker's value for "Other payment". */
export const OTHER_PAYMENT = "other";

/** The picker's value for a debt. */
export const getDebtKey = (debt: Pick<Debt, "from" | "to" | "currency">) => `${debt.currency}-${debt.from}-${debt.to}`;
