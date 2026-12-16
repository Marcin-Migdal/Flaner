import { Badge, ShadcnCheckbox } from "@flaner/ui-components";
import { PenLine, Repeat } from "lucide-react";
import { memo, useContext } from "react";
import type { BudgetTransaction } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { ImportPreviewStatus } from "../../../../utils/statementImport";
import { ImportRecurringToggle } from "../ImportRecurringToggle";
import { ImportRowsContext, isSelectableRow, needsAmount, type ImportRowsState } from "./importRowsState";
import { importRowSlotsStyles as styles } from "./ImportRowSlots.styles";

const STATUS_BADGE = { new: "success", duplicate: "warning", pending: "neutral" } as const;

type RowCheckboxProps = {
  transactionId: string;
  payee: string;
  checked: boolean;
  disabled: boolean;
  onToggle: ImportRowsState["onToggle"];
};

const RowCheckbox = memo(function RowCheckbox({ transactionId, payee, checked, disabled, onToggle }: RowCheckboxProps) {
  const { t } = usePlanningTranslations();
  return (
    <ShadcnCheckbox
      className={styles.checkbox}
      checked={checked}
      disabled={disabled}
      aria-label={t("budget.import.preview.select", { payee })}
      onCheckedChange={(next) => onToggle(transactionId, next === true)}
    />
  );
});

type RowStatusProps = {
  transactionId: string;
  className: string;
  status: ImportPreviewStatus;
  needsAmount: boolean;
  /** The guessed repeat rule in words, on the row carrying the Recurring? toggle. */
  rule: string | null;
  recurringOn: boolean;
  onToggleRecurring: ImportRowsState["onToggleRecurring"];
};

const RowStatus = memo(function RowStatus({
  transactionId,
  className,
  status,
  needsAmount: missing,
  rule,
  recurringOn,
  onToggleRecurring,
}: RowStatusProps) {
  const { t } = usePlanningTranslations();
  return (
    <span className={className}>
      {rule !== null && (
        <ImportRecurringToggle
          rule={rule}
          pressed={recurringOn}
          onPressedChange={(on) => onToggleRecurring(transactionId, on)}
        />
      )}
      {missing ? (
        <Badge variant="warning">
          <PenLine aria-hidden="true" />
          {t("budget.import.preview.status.noAmount")}
        </Badge>
      ) : (
        <Badge variant={STATUS_BADGE[status]}>{t(`budget.import.preview.status.${status}`)}</Badge>
      )}
    </span>
  );
});

const FromRecurringNote = memo(function FromRecurringNote() {
  const { t } = usePlanningTranslations();
  return (
    <span className={styles.amountNote} title={t("budget.import.preview.fromRecurringHint")}>
      <Repeat aria-hidden="true" />
      {t("budget.import.preview.fromRecurring")}
    </span>
  );
});

type SlotProps = { transaction: BudgetTransaction };

/** Before the row: its import checkbox. */
export const ImportRowStart = ({ transaction }: SlotProps) => {
  const state = useContext(ImportRowsContext);
  const row = state?.rowsById.get(transaction.id);
  if (!state) return null;
  const selectable = !!row && isSelectableRow(row);
  return (
    <RowCheckbox
      transactionId={transaction.id}
      payee={transaction.payee}
      checked={selectable && state.selected.has(transaction.id)}
      disabled={!selectable}
      onToggle={state.onToggle}
    />
  );
};

/** The row's Recurring? toggle and status; desktop after the category, phones on a line below. */
const RowStatusSlot = ({ transaction, className }: SlotProps & { className: string }) => {
  const state = useContext(ImportRowsContext);
  const row = state?.rowsById.get(transaction.id);
  if (!state || !row) return null;
  return (
    <RowStatus
      transactionId={transaction.id}
      className={className}
      status={row.status}
      needsAmount={needsAmount(row)}
      rule={state.recurringRules.get(transaction.id) ?? null}
      recurringOn={state.recurringOn.has(transaction.id)}
      onToggleRecurring={state.onToggleRecurring}
    />
  );
};

export const ImportRowEnd = ({ transaction }: SlotProps) => <RowStatusSlot transaction={transaction} className={styles.rowEnd} />;

/** Phones: no line for a plain new row (most of them are), so the list stays short. */
export const ImportRowFooter = ({ transaction }: SlotProps) => {
  const state = useContext(ImportRowsContext);
  const row = state?.rowsById.get(transaction.id);
  if (row?.status === "new" && !needsAmount(row) && !state?.recurringRules.has(transaction.id)) return null;
  return <RowStatusSlot transaction={transaction} className={styles.rowFooter} />;
};

/** Under the amount: where an amount the file did not give came from. */
export const ImportAmountNote = ({ transaction }: SlotProps) => {
  const state = useContext(ImportRowsContext);
  return state?.rowsById.get(transaction.id)?.amountFromRecurring ? <FromRecurringNote /> : null;
};
