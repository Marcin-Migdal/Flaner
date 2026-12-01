import { differenceInCalendarDays, format, getDaysInMonth, getISODay, parseISO } from "date-fns";
import type {
  BudgetAccount,
  BudgetCategoryType,
  BudgetRecurring,
  BudgetRecurringMatch,
  BudgetTransaction,
  IsoWeekday,
  RepeatPattern,
  RepeatRule,
  RepeatRuleInput,
} from "../../api/budget";
import { daysApart, MATCH_WINDOW_DAYS, recurringTransactionIds, toMatch } from "../recurringTransactions";
import { occurrencesBetween, resolveRepeatEnd, shiftDay } from "../repeatRules";
import type { ImportPreviewRow } from "../statementImport";

/**
 * Recurring suggestions (GLOSSARY → Recurring suggestion): groups of past transactions with the same account, type
 * and counterparty that repeat weekly (every 1–2 weeks, ±1 day) or monthly (every 1–3 months, ±3 days), with a
 * guessed `RepeatPattern`. Pure — computed from the decrypted history each time, nothing stored but dismissed keys.
 */

/** A suggestion needs at least this many transactions after the amount filter. */
export const MIN_SUGGESTION_TRANSACTIONS = 3;

/** Transactions further than this share of the group's median amount (main currency) are left out of the group. */
export const SUGGESTION_AMOUNT_TOLERANCE = 0.15;

/** One transaction of a suggestion and the due date of the guessed rule it stands for (its day shift). */
export type RecurringSuggestionTransaction = {
  transaction: BudgetTransaction;
  /** `YYYY-MM-DD`: the guessed rule's day nearest to the transaction. */
  dueDate: string;
};

export type RecurringSuggestion = {
  /** Grouping key (account + type + counterparty): what a dismissal stores. */
  key: string;
  accountId: string;
  type: BudgetCategoryType;
  /** The newest transaction's payee (its counterparty account number when it has no payee). */
  counterparty: string;
  /** Oldest first. */
  transactions: RecurringSuggestionTransaction[];
  pattern: RepeatPattern;
  /** Median amount in `currency` (the newest transaction's). */
  amount: number;
  currency: string;
  /** Median amount in the main currency. */
  amountMain: number;
  /** The amounts are not all equal (shown as `≈`). */
  amountsVary: boolean;
  /**
   * Import preview: `rowNumber` of the group's newest file row that will be imported (status `new`), or `null` when
   * the group has none. Only this row carries the Recurring? toggle.
   */
  newestFileRowNumber: number | null;
};

export type RecurringSuggestionsInput = {
  /** The history (e.g. the last 12 months), any order. */
  transactions: BudgetTransaction[];
  /** Transactions of hidden accounts (or of accounts not listed) are ignored. */
  accounts: BudgetAccount[];
  /** Transactions already matched to an occurrence of any of them are ignored. */
  recurring: BudgetRecurring[];
  /** Grouping keys the user marked Not recurring. */
  dismissedKeys: string[];
  /**
   * Import preview: the file's rows. `new` rows join the history; duplicates (already in it) and pending holds are
   * ignored and never carry the toggle. Statement error rows hold no transaction, so they never appear here.
   */
  fileRows?: Pick<ImportPreviewRow, "status" | "rowNumber" | "transaction">[];
};

type Rhythm = { frequency: "weekly" | "monthly"; interval: number };

/** Weekly every 1–2 weeks, monthly every 1–3 months; no 6-month or yearly rhythms (too little history). */
const RHYTHMS: Rhythm[] = [
  { frequency: "weekly", interval: 1 },
  { frequency: "weekly", interval: 2 },
  { frequency: "monthly", interval: 1 },
  { frequency: "monthly", interval: 2 },
  { frequency: "monthly", interval: 3 },
];

const TOLERANCE_DAYS: Record<Rhythm["frequency"], number> = { weekly: 1, monthly: 3 };

const toDay = (date: Date) => format(date, "yyyy-MM-dd");

const daysBetween = (from: string, to: string) => differenceInCalendarDays(parseISO(to), parseISO(from));

/** Lowercased, trimmed, without trailing digits and spaces ("NETFLIX.COM 123" → "netflix.com"). */
const normalizeCounterpartyPayee = (payee: string) => payee.toLocaleLowerCase().trim().replace(/[\d\s]+$/, "");

const counterpartyOf = (transaction: BudgetTransaction) => {
  if (transaction.counterpartyAccount) return `account:${transaction.counterpartyAccount}`;
  const payee = normalizeCounterpartyPayee(transaction.payee);
  return payee ? `payee:${payee}` : null;
};

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
};

const isLastDayOfMonth = (day: string) => {
  const date = parseISO(day);
  return date.getDate() === getDaysInMonth(date);
};

/**
 * `"last"` when every transaction sits on its month's last day on different day numbers (31, 28, 30…); otherwise the
 * most common day of month, a tie going to the newest transaction's (a steady 30th stays 30, also in April).
 */
const guessMonthDay = (dates: string[]): number | "last" => {
  const days = dates.map((date) => parseISO(date).getDate());
  if (dates.every(isLastDayOfMonth) && new Set(days).size > 1) return "last";
  const counts = new Map<number, number>();
  for (const day of days) counts.set(day, (counts.get(day) ?? 0) + 1);
  const top = Math.max(...counts.values());
  return [...days].reverse().find((day) => counts.get(day) === top) ?? days[days.length - 1];
};

const isIsoWeekday = (value: number): value is IsoWeekday => value >= 1 && value <= 7;

const guessPattern = (rhythm: Rhythm, dates: string[]): RepeatPattern => {
  if (rhythm.frequency === "monthly") {
    return { frequency: "monthly", interval: rhythm.interval, day: guessMonthDay(dates) };
  }
  const weekday = getISODay(parseISO(dates[0]));
  return { frequency: "weekly", interval: rhythm.interval, weekdays: isIsoWeekday(weekday) ? [weekday] : [] };
};

/** The pattern's day nearest to `date` (weekly: the same week ±3 days; monthly: the previous, same or next month). */
const nearestDueDate = (pattern: RepeatPattern, date: string): string => {
  const day = parseISO(date);
  if (pattern.frequency === "weekly") {
    const offset = (((pattern.weekdays[0] ?? getISODay(day)) - getISODay(day) + 10) % 7) - 3;
    return toDay(new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset));
  }
  // Never guessed (no yearly rhythm); narrows the pattern to monthly
  if (pattern.frequency === "yearly") return date;
  const candidates = [-1, 0, 1].map((shift) => {
    const month = new Date(day.getFullYear(), day.getMonth() + shift, 1);
    const last = getDaysInMonth(month);
    return toDay(new Date(month.getFullYear(), month.getMonth(), pattern.day === "last" ? last : Math.min(pattern.day, last)));
  });
  return candidates.reduce((best, candidate) =>
    Math.abs(daysBetween(candidate, date)) < Math.abs(daysBetween(best, date)) ? candidate : best,
  );
};

const monthIndex = (day: string) => {
  const date = parseISO(day);
  return date.getFullYear() * 12 + date.getMonth();
};

/** Each transaction lies within the rhythm's tolerance of its due date, and the due dates step by exactly its interval. */
const fitsRhythm = ({ frequency, interval }: Rhythm, dates: string[], dueDates: string[]) =>
  dates.every((date, index) => Math.abs(daysBetween(dueDates[index], date)) <= TOLERANCE_DAYS[frequency]) &&
  dueDates
    .slice(1)
    .every((due, index) =>
      frequency === "weekly"
        ? daysBetween(dueDates[index], due) === 7 * interval
        : monthIndex(due) - monthIndex(dueDates[index]) === interval,
    );

const byDateThenId = (a: BudgetTransaction, b: BudgetTransaction) =>
  a.date.localeCompare(b.date) || a.id.localeCompare(b.id);

/**
 * The current recurring suggestions, newest activity first. Left out before grouping: excluded transactions, hidden
 * accounts' transactions and transactions already matched to a recurring transaction. A group drops transactions
 * outside ±15% of its median amount, then needs at least 3 transactions that each lie within the rhythm's tolerance
 * of the guessed rule's consecutive due dates (no skipped or extra due date).
 */
export const findRecurringSuggestions = ({
  transactions,
  accounts,
  recurring,
  dismissedKeys,
  fileRows = [],
}: RecurringSuggestionsInput): RecurringSuggestion[] => {
  const visibleAccounts = new Set(accounts.filter((account) => !account.hidden).map((account) => account.id));
  const matched = recurringTransactionIds(recurring);
  const dismissed = new Set(dismissedKeys);
  const importedRows = fileRows.filter((row) => row.status === "new");
  const fileRowNumbers = new Map(importedRows.map((row) => [row.transaction.id, row.rowNumber]));

  const groups = new Map<string, BudgetTransaction[]>();
  for (const transaction of [...transactions, ...importedRows.map((row) => row.transaction)]) {
    if (transaction.excluded || !visibleAccounts.has(transaction.accountId) || matched.has(transaction.id)) continue;
    const counterparty = counterpartyOf(transaction);
    if (!counterparty) continue;
    const key = `${transaction.accountId}|${transaction.type}|${counterparty}`;
    if (dismissed.has(key)) continue;
    groups.set(key, [...(groups.get(key) ?? []), transaction]);
  }

  return [...groups.entries()]
    .flatMap(([key, group]): RecurringSuggestion[] => {
      if (group.length < MIN_SUGGESTION_TRANSACTIONS) return [];
      const groupMedian = median(group.map((transaction) => transaction.amountMain));
      const kept = group
        .filter(
          (transaction) =>
            Math.abs(transaction.amountMain - groupMedian) <= SUGGESTION_AMOUNT_TOLERANCE * groupMedian,
        )
        .sort(byDateThenId);
      if (kept.length < MIN_SUGGESTION_TRANSACTIONS) return [];

      const dates = kept.map((transaction) => transaction.date);
      const match = RHYTHMS.map((rhythm) => {
        const pattern = guessPattern(rhythm, dates);
        return { rhythm, pattern, dueDates: dates.map((date) => nearestDueDate(pattern, date)) };
      }).find(({ rhythm, dueDates }) => fitsRhythm(rhythm, dates, dueDates));
      if (!match) return [];

      const newest = kept[kept.length - 1];
      const newestFileRow = [...kept].reverse().find((transaction) => fileRowNumbers.has(transaction.id));
      return [
        {
          key,
          accountId: newest.accountId,
          type: newest.type,
          counterparty: newest.payee.trim() || newest.counterpartyAccount || "",
          transactions: kept.map((transaction, index) => ({ transaction, dueDate: match.dueDates[index] })),
          pattern: match.pattern,
          amount: median(kept.map((transaction) => transaction.amount)),
          currency: newest.currency,
          amountMain: median(kept.map((transaction) => transaction.amountMain)),
          amountsVary: kept.some((transaction) => transaction.amount !== newest.amount),
          newestFileRowNumber: newestFileRow ? (fileRowNumbers.get(newestFileRow.id) ?? null) : null,
        },
      ];
    })
    .sort(
      (a, b) =>
        (b.transactions.at(-1)?.transaction.date ?? "").localeCompare(a.transactions.at(-1)?.transaction.date ?? "") ||
        a.key.localeCompare(b.key),
    );
};

/**
 * Where a rule made from a group starts: the oldest transaction's date, or its due date under `pattern` when it was
 * paid up to 7 days late (so that day stays the first occurrence).
 */
export const groupRuleStart = (pattern: RepeatPattern, oldestDate: string): string => {
  const due = nearestDueDate(pattern, oldestDate);
  return due < oldestDate && daysApart(due, oldestDate) <= MATCH_WINDOW_DAYS ? due : oldestDate;
};

/**
 * Add as recurring (and the import's Recurring? toggle): the recurring transaction a suggestion's `transactions`
 * become under `rule` (the guessed one, possibly edited). The rule starts at `groupRuleStart`; account, type, amount and
 * currency come from the oldest transaction, payee and category from the newest (the latest decision wins). Every
 * transaction is stored as an occurrence matched by hand (`manual`, so automatic re-matching keeps it whatever its
 * category or payee): each takes the occurrence nearest to it, within 7 days, closest pairs first. Pure (no reads or writes), so an import can run it inside its own transaction.
 * Throws `errors.budget.recurringNoOccurrence` when the rule has no occurrence near the transactions and
 * `errors.budget.recurringFirstTooFar` when the oldest transaction gets none and `errors.budget.recurringGroupMismatch`
 * when another one gets none (an edited rule that no longer fits the suggestion).
 */
export const recurringFromGroup = (
  transactions: BudgetTransaction[],
  { pattern, end }: RepeatRuleInput,
  { id, createdAt }: Pick<BudgetRecurring, "id" | "createdAt">,
): BudgetRecurring => {
  const sorted = [...transactions].sort(byDateThenId);
  const oldest = sorted[0];
  const newest = sorted[sorted.length - 1];
  if (!oldest || !newest) throw new Error("planning:errors.budget.recurringNoOccurrence");

  const start = groupRuleStart(pattern, oldest.date);
  const rule: RepeatRule = { pattern, start, end: resolveRepeatEnd(pattern, start, end) };
  const dueDates = occurrencesBetween(rule, start, shiftDay(newest.date, MATCH_WINDOW_DAYS));
  if (dueDates.length === 0) throw new Error("planning:errors.budget.recurringNoOccurrence");

  const pairs = dueDates
    .flatMap((dueDate) =>
      sorted
        .map((transaction) => ({ dueDate, transaction, distance: daysApart(transaction.date, dueDate) }))
        .filter(({ distance }) => distance <= MATCH_WINDOW_DAYS),
    )
    .sort((a, b) => a.distance - b.distance || a.dueDate.localeCompare(b.dueDate) || byDateThenId(a.transaction, b.transaction));
  const matched = new Map<string, BudgetRecurringMatch>();
  const used = new Set<string>();
  for (const { dueDate, transaction } of pairs) {
    if (matched.has(dueDate) || used.has(transaction.id)) continue;
    matched.set(dueDate, { ...toMatch(transaction), manual: true });
    used.add(transaction.id);
  }
  if (!used.has(oldest.id)) throw new Error("planning:errors.budget.recurringFirstTooFar");
  if (used.size < sorted.length) throw new Error("planning:errors.budget.recurringGroupMismatch");

  return {
    id,
    accountId: oldest.accountId,
    type: oldest.type,
    payee: newest.payee,
    categoryId: newest.categoryId,
    amount: oldest.amount,
    currency: oldest.currency,
    amountMain: oldest.amountMain,
    rule,
    occurrences: Object.fromEntries([...matched].sort(([a], [b]) => a.localeCompare(b))),
    createdAt,
  };
};
