import { useMoneyFormatter } from "@flaner/shared/hooks";
import { toMinorUnits } from "@flaner/shared/utils";
import { IconTextField, TextField } from "@flaner/ui-components";
import { parseISO } from "date-fns";
import { Search } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { OverflowTooltip } from "../../../OverflowTooltip";
import type { BudgetAccount, BudgetTransaction } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { splitRest } from "../../../../utils/splitOffs";
import { matchesTransactionSearch } from "../../../../utils/transactionFilters";
import { refundCandidatesStyles as styles } from "./RefundCandidates.styles";

export type RefundCandidatesProps = {
  /** Likeliest first. */
  candidates: BudgetTransaction[];
  accounts: BudgetAccount[];
  /** The most a refund can be, formatted: named when nothing matches. */
  limit: string;
  /** The radio group's name. */
  name: string;
  /** The picked candidate's id, or empty. */
  value: string;
  onPick: (candidate: BudgetTransaction) => void;
};

/** Enter in a filter must not submit the form around it, which links the picked refund. */
const ignoreEnter = (event: KeyboardEvent) => {
  if (event.key === "Enter") event.preventDefault();
};

/** The incomes a refund can be picked from, narrowed by one search (payee or description) and an amount range. */
export const RefundCandidates = ({ candidates, accounts, limit, name, value, onPick }: RefundCandidatesProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" });

  const shown = candidates.filter((candidate) => {
    // As the list shows it: what is left of a split income
    const amount = splitRest(candidate);
    return (
      // The picked one stays in sight: it is what saving links
      candidate.id === value ||
      (matchesTransactionSearch(candidate, search) &&
        (from === "" || amount >= toMinorUnits(Number(from))) &&
        (to === "" || amount <= toMinorUnits(Number(to))))
    );
  });

  return (
    <div className={styles.root}>
      <div className={styles.filters}>
        <div className={styles.search}>
          <IconTextField
            type="search"
            size="lg"
            alwaysOpen
            icon={<Search aria-hidden="true" />}
            aria-label={t("budget.refundLink.search")}
            placeholder={t("budget.refundLink.search")}
            isClearable
            onClear={() => setSearch("")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={ignoreEnter}
          />
        </div>
        <TextField
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          label={t("budget.refundLink.amountFrom")}
          value={from}
          onChange={(event) => setFrom(event.target.value)}
          onKeyDown={ignoreEnter}
        />
        <TextField
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          label={t("budget.refundLink.amountTo")}
          value={to}
          onChange={(event) => setTo(event.target.value)}
          onKeyDown={ignoreEnter}
        />
      </div>

      {shown.length === 0 ? (
        <p className={styles.empty} role="status">
          {t("budget.refundLink.noMatches", { amount: limit })}
        </p>
      ) : (
        <div role="radiogroup" aria-label={t("budget.refundLink.candidates")} className={styles.list}>
          {shown.map((candidate) => (
            <label key={candidate.id} className={styles.candidate}>
              <input
                type="radio"
                name={name}
                className={styles.radio}
                checked={value === candidate.id}
                onChange={() => onPick(candidate)}
              />
              <span className={styles.body}>
                <OverflowTooltip content={candidate.payee}>
                  <span className={styles.payee}>{candidate.payee}</span>
                </OverflowTooltip>
                <span className={styles.meta}>
                  {[dateFormat.format(parseISO(candidate.date)), accountNames.get(candidate.accountId), candidate.description]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className={styles.amount}>{format(splitRest(candidate), candidate.currency)}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
};
