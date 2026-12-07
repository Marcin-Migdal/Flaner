import { useMoneyFormatter } from "@flaner/shared/hooks";
import { Badge, Select } from "@flaner/ui-components";
import { parseISO } from "date-fns";
import { EyeOff } from "lucide-react";
import type { BudgetRecurring } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { signedAmount } from "../../../../utils/monthLedger";
import type { JoinCandidate } from "../../../../utils/plannerRecurring";
import { expectedAmount } from "../../../../utils/recurringTransactions";
import { joinRecurringPanelStyles as styles } from "./JoinRecurringPanel.styles";

/** What is picked: a recurring transaction and one of its unpaid occurrences. */
export type JoinPick = { recurring: BudgetRecurring; dueDate: string };

export type JoinRecurringPanelProps = {
  /** Nearest first (`joinCandidates`). */
  candidates: JoinCandidate[];
  pick: JoinPick | null;
  onPick: (pick: JoinPick) => void;
  /** Today, for the occurrences' status (`YYYY-MM-DD`). */
  today: string;
};

/**
 * Make recurring → Add to existing (#264): the recurring transactions a transaction can pay an occurrence of, excluded
 * ones marked, and the occurrence. Picking an excluded one warns that the transaction gets excluded too.
 */
export const JoinRecurringPanel = ({ candidates, pick, onPick, today }: JoinRecurringPanelProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" });
  const dueLabel = (dueDate: string) =>
    `${dateFormat.format(parseISO(dueDate))} · ${t(`budget.recurring.status.${dueDate < today ? "overdue" : "upcoming"}`)}`;
  const picked = candidates.find((candidate) => candidate.recurring.id === pick?.recurring.id);
  const occurrenceOptions = (picked?.dueDates ?? []).map((dueDate) => ({ value: dueDate, label: dueLabel(dueDate) }));

  return (
    <>
      <div className={styles.candidatesBlock}>
        <div role="radiogroup" aria-label={t("budget.recurringForm.existing.candidates")} className={styles.candidates}>
          {candidates.map(({ recurring, dueDates }) => (
            <label key={recurring.id} className={styles.candidate}>
              <input
                type="radio"
                name="joinRecurring"
                className={styles.radio}
                checked={pick?.recurring.id === recurring.id}
                onChange={() => onPick({ recurring, dueDate: dueDates[0] })}
              />
              <span className={styles.candidateBody}>
                <span className={styles.candidatePayeeLine}>
                  <span className={styles.candidatePayee}>{recurring.payee}</span>
                  {recurring.excluded && (
                    <Badge variant="neutral" size="sm">
                      {t("budget.recurring.excluded")}
                    </Badge>
                  )}
                </span>
                <span className={styles.candidateMeta}>{dueLabel(dueDates[0])}</span>
              </span>
              <span className={styles.candidateAmount}>
                {format(signedAmount(recurring.type, expectedAmount(recurring).amount), recurring.currency)}
              </span>
            </label>
          ))}
        </div>
        <p className={styles.hint}>{t("budget.recurringForm.existing.hint")}</p>
      </div>

      {pick && (
        <Select
          label={t("budget.recurringForm.existing.occurrence")}
          name="joinOccurrence"
          options={occurrenceOptions}
          value={occurrenceOptions.find((option) => option.value === pick.dueDate) ?? null}
          onChange={(option) => option && onPick({ recurring: pick.recurring, dueDate: option.value })}
          description={t("budget.recurringForm.existing.occurrenceHint")}
        />
      )}

      {pick?.recurring.excluded && (
        <p className={styles.warning} role="status">
          <EyeOff aria-hidden="true" />
          {t("budget.recurringForm.existing.excludedWarning")}
        </p>
      )}
    </>
  );
};
