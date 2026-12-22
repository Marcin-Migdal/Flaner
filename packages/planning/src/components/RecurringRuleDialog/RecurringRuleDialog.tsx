import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormDatePicker,
  FormSelect,
  FormTextField,
  Select,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@flaner/ui-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { getISODay, parseISO } from "date-fns";
import { useEffect, useMemo, useState } from "react";
import { FormProvider, useController, useForm, useWatch } from "react-hook-form";
import {
  REPEAT_END_TYPES,
  REPEAT_FREQUENCIES,
  type BudgetAccount,
  type BudgetRecurring,
  type BudgetTransaction,
  type IsoWeekday,
  type RepeatPattern,
  type RepeatRule,
} from "../../api/budget";
import {
  useAddBudgetRecurringFromSuggestionMutation,
  useLinkBudgetOccurrenceMutation,
  useMakeBudgetRecurringMutation,
  useUpdateBudgetRecurringRuleMutation,
} from "../../hooks/api/mutation";
import { useGetBudgetRecurringQuery } from "../../hooks/api/query";
import { SharedAccountMarker } from "../SharedAccountMarker";
import { useBudgetWriteErrorToast } from "../../hooks/useBudgetWriteErrorToast";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { useRepeatRuleText, useWeekdayNames } from "../../hooks/useRepeatRuleText";
import { joinCandidates } from "../../utils/plannerRecurring";
import { groupRuleStart, type RecurringSuggestion } from "../../utils/recurringSuggestions";
import { occurrences, resolveRepeatEnd, todayDay } from "../../utils/repeatRules";
import { getBudgetRecurringSchema, toRepeatRuleInput, type BudgetRecurringFormData } from "../../utils/schemas";
import { JoinRecurringPanel, type JoinPick } from "./components/JoinRecurringPanel";
import { recurringRuleDialogStyles as styles } from "./RecurringRuleDialog.styles";

const WEEKDAYS: IsoWeekday[] = [1, 2, 3, 4, 5, 6, 7];
const PREVIEW_COUNT = 3;

export type RecurringRuleDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Make recurring: this transaction becomes the first occurrence (the rule starts on its date). */
  transaction?: BudgetTransaction | null;
  /** Edit rule: the new rule applies from today. */
  recurring?: BudgetRecurring | null;
  /** Add as recurring: prefilled with the guessed rule; the suggestion's transactions become the occurrences. */
  suggestion?: RecurringSuggestion | null;
  /** The rule's account: a shared one shows the Users marker by the title. */
  account?: BudgetAccount;
  /** Disables saving (e.g. offline). */
  saveDisabled?: boolean;
};

/** Make recurring's tabs (#264): a new recurring transaction, or an occurrence of an existing one. */
type MakeMode = "new" | "existing";

const isMakeMode = (value: string): value is MakeMode => value === "new" || value === "existing";

const isFrequency = (value: string): value is BudgetRecurringFormData["frequency"] =>
  REPEAT_FREQUENCIES.some((frequency) => frequency === value);

const defaultValues = (start: Date, rule?: Pick<RepeatRule, "pattern" | "end">): BudgetRecurringFormData => {
  const fromStart: BudgetRecurringFormData = {
    frequency: "monthly",
    interval: 1,
    weekdays: WEEKDAYS.filter((weekday) => weekday === getISODay(start)),
    monthDay: start.getDate(),
    yearMonth: start.getMonth() + 1,
    yearDay: start.getDate(),
    endType: "never",
    endDate: null,
    endCount: null,
  };
  if (!rule) return fromStart;

  const { pattern, end } = rule;
  const patternValues = (rule: RepeatPattern): Partial<BudgetRecurringFormData> => {
    if (rule.frequency === "weekly") return { weekdays: rule.weekdays };
    if (rule.frequency === "monthly") return { monthDay: rule.day };
    return { yearMonth: rule.month, yearDay: rule.day };
  };
  return {
    ...fromStart,
    ...patternValues(pattern),
    frequency: pattern.frequency,
    interval: pattern.interval,
    endType: end.type,
    endDate: end.type === "until" ? parseISO(end.date) : null,
    endCount: end.type === "after" ? end.count : null,
  };
};

/**
 * The repeat rule editor: Make recurring (from a transaction), Add as recurring (from a Recurring suggestion) or Edit
 * rule (of a recurring transaction). Make recurring also offers Add to existing: the transaction pays an unpaid
 * occurrence of a recurring transaction it fits (`joinCandidates`).
 */
export const RecurringRuleDialog = ({
  open,
  onOpenChange,
  transaction,
  recurring,
  suggestion,
  account,
  saveDisabled,
}: RecurringRuleDialogProps) => {
  const { t, i18n } = usePlanningTranslations();
  const showWriteError = useBudgetWriteErrorToast();
  const describeRule = useRepeatRuleText();
  const weekdayName = useWeekdayNames();
  const { mutateAsync: makeRecurring, isPending: isMaking } = useMakeBudgetRecurringMutation();
  const { mutateAsync: updateRule, isPending: isUpdating } = useUpdateBudgetRecurringRuleMutation();
  const { mutateAsync: addFromSuggestion, isPending: isAdding } = useAddBudgetRecurringFromSuggestionMutation();
  const { mutateAsync: linkOccurrence, isPending: isLinking } = useLinkBudgetOccurrenceMutation();
  const isPending = isMaking || isUpdating || isAdding || isLinking;

  const recurringList = useGetBudgetRecurringQuery();
  const today = todayDay();
  const candidates = useMemo(
    () => (transaction ? joinCandidates(transaction, recurringList.data ?? [], today) : []),
    [transaction, recurringList.data, today],
  );
  const [mode, setMode] = useState<MakeMode>("new");
  const [pick, setPick] = useState<JoinPick | null>(null);
  const joining = mode === "existing" && !!transaction;

  // A new rule starts on the transaction's date (or where a suggestion's group starts); an edited one today
  const startDay =
    transaction?.date ??
    (suggestion ? groupRuleStart(suggestion.pattern, suggestion.transactions[0].transaction.date) : todayDay());
  const start = useMemo(() => parseISO(startDay), [startDay]);
  const initialRule = useMemo((): Pick<RepeatRule, "pattern" | "end"> | undefined => {
    if (recurring) return recurring.rule;
    if (suggestion) return { pattern: suggestion.pattern, end: { type: "never" } };
    return undefined;
  }, [recurring, suggestion]);
  const schema = useMemo(() => getBudgetRecurringSchema(t, start), [t, start]);

  const methods = useForm<BudgetRecurringFormData>({
    resolver: zodResolver(schema),
    defaultValues: defaultValues(start, initialRule),
  });
  const { control, setValue, reset, handleSubmit } = methods;

  useEffect(() => {
    if (open) reset(defaultValues(start, initialRule));
  }, [open, start, initialRule, reset]);

  // Every close starts the next Make recurring on New recurring
  const close = () => {
    setMode("new");
    setPick(null);
    onOpenChange(false);
  };

  const changeMode = (value: string) => {
    if (!isMakeMode(value)) return;
    setMode(value);
    const [first] = candidates;
    if (value === "existing" && !pick && first) setPick({ recurring: first.recurring, dueDate: first.dueDates[0] });
  };

  const join = async () => {
    if (!transaction || !pick) return;
    try {
      await linkOccurrence({ recurring: pick.recurring, dueDate: pick.dueDate, transaction });
      close();
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, { retry: () => void join(), fallbackKey: "toasts.budget.recurringLinkError" });
      }
    }
  };

  const values = useWatch({ control });
  const { field: weekdaysField, fieldState: weekdaysState } = useController({ control, name: "weekdays" });
  const { field: monthDayField } = useController({ control, name: "monthDay" });
  const { field: yearMonthField } = useController({ control, name: "yearMonth" });
  const { field: yearDayField } = useController({ control, name: "yearDay" });

  const dayOptions = Array.from({ length: 31 }, (_, index) => ({ value: String(index + 1), label: String(index + 1) }));
  const monthDayOptions = [...dayOptions, { value: "last", label: t("budget.recurringForm.lastDay") }];
  const monthFormat = new Intl.DateTimeFormat(i18n.language, { month: "long" });
  const monthOptions = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: monthFormat.format(new Date(2024, index, 1)),
  }));
  const endOptions = REPEAT_END_TYPES.map((value) => ({ value, label: t(`budget.recurringForm.ends.${value}`) }));
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" });

  // What the rule means, once the form is valid: its words and the next few due dates
  const parsed = schema.safeParse(values);
  const preview = (() => {
    if (!parsed.success) return null;
    const { pattern, end } = toRepeatRuleInput(parsed.data);
    const rule = { pattern, start: startDay, end: resolveRepeatEnd(pattern, startDay, end) };
    const next: string[] = [];
    for (const day of occurrences(rule)) {
      if (next.length === PREVIEW_COUNT) break;
      next.push(day);
    }
    return { text: describeRule(rule), next: next.map((day) => dateFormat.format(parseISO(day))).join(", ") };
  })();

  const onSubmit = async (data: BudgetRecurringFormData) => {
    const rule = toRepeatRuleInput(data);
    try {
      if (recurring) await updateRule({ recurring, rule });
      else if (transaction) await makeRecurring({ transaction, rule });
      else if (suggestion) {
        await addFromSuggestion({ transactions: suggestion.transactions.map((item) => item.transaction), rule });
      }
      close();
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, { retry: () => void handleSubmit(onSubmit)(), fallbackKey: "toasts.budget.saveError" });
      }
    }
  };

  const frequency = values.frequency ?? "monthly";
  const selectedWeekdays = weekdaysField.value;

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className={styles.content}>
        <DialogHeader>
          <div className={styles.titleLine}>
            <DialogTitle>{t(recurring ? "budget.recurringForm.editTitle" : "budget.recurringForm.title")}</DialogTitle>
            <SharedAccountMarker account={account} tip="recurring" />
          </div>
          <DialogDescription>
            {recurring && t("budget.recurringForm.editDescription", { payee: recurring.payee })}
            {!recurring &&
              suggestion &&
              t("budget.recurringForm.suggestionDescription", {
                payee: suggestion.counterparty,
                date: dateFormat.format(parseISO(suggestion.transactions[0].transaction.date)),
              })}
            {joining && t("budget.recurringForm.existing.description", { payee: transaction.payee })}
            {!recurring &&
              !suggestion &&
              !joining &&
              t("budget.recurringForm.description", {
                  payee: transaction?.payee ?? "",
                  date: dateFormat.format(start),
                })}
          </DialogDescription>
        </DialogHeader>

        <FormProvider {...methods}>
          <form
            className={styles.form}
            onSubmit={(event) => {
              if (!joining) return void handleSubmit(onSubmit)(event);
              event.preventDefault();
              void join();
            }}
            noValidate
          >
            <div className={styles.body}>
              {transaction && (
                <Tabs className={styles.modeTabs} value={mode} onValueChange={changeMode}>
                  <TabsList className={styles.modeTabsList} aria-label={t("budget.recurringForm.mode")}>
                    <TabsTrigger value="new">{t("budget.recurringForm.modes.new")}</TabsTrigger>
                    <TabsTrigger value="existing" disabled={candidates.length === 0}>
                      {t("budget.recurringForm.modes.existing")}
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              )}

              {joining && <JoinRecurringPanel candidates={candidates} pick={pick} onPick={setPick} today={today} />}

              {!joining && (
                <>
                  <Tabs
                    className={styles.frequencyTabs}
                    value={frequency}
                    onValueChange={(value) => isFrequency(value) && setValue("frequency", value)}
                  >
                    <TabsList className={styles.frequencyTabsList} aria-label={t("budget.recurringForm.frequency")}>
                      {REPEAT_FREQUENCIES.map((value) => (
                        <TabsTrigger key={value} value={value}>
                          {t(`budget.recurringForm.frequencies.${value}`)}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>

                  <FormTextField
                    name="interval"
                    type="number"
                    min={1}
                    max={99}
                    label={t("budget.recurringForm.interval")}
                    description={t(`budget.recurringForm.units.${frequency}`, { count: values.interval ?? 1 })}
                  />

                  {frequency === "weekly" && (
                    <fieldset className={styles.weekdays}>
                      <legend className={styles.weekdaysLabel}>{t("budget.recurringForm.weekdays")}</legend>
                      <div className={styles.weekdayButtons}>
                        {WEEKDAYS.map((weekday) => {
                          const pressed = selectedWeekdays.includes(weekday);
                          return (
                            <Button
                              key={weekday}
                              type="button"
                              size="sm"
                              variant={pressed ? "brand" : "outline"}
                              className={styles.weekdayButton}
                              aria-pressed={pressed}
                              onClick={() =>
                                weekdaysField.onChange(
                                  pressed
                                    ? selectedWeekdays.filter((day) => day !== weekday)
                                    : [...selectedWeekdays, weekday],
                                )
                              }
                            >
                              {weekdayName(weekday)}
                            </Button>
                          );
                        })}
                      </div>
                      {weekdaysState.error && <p className={styles.error}>{weekdaysState.error.message}</p>}
                    </fieldset>
                  )}

                  {frequency === "monthly" && (
                    <Select
                      label={t("budget.recurringForm.monthDay")}
                      name={monthDayField.name}
                      options={monthDayOptions}
                      value={monthDayOptions.find((option) => option.value === String(monthDayField.value)) ?? null}
                      onChange={(option) => option && monthDayField.onChange(option.value === "last" ? "last" : Number(option.value))}
                      onBlur={monthDayField.onBlur}
                      description={t("budget.recurringForm.monthDayHint")}
                    />
                  )}

                  {frequency === "yearly" && (
                    <div className={styles.grid}>
                      <Select
                        label={t("budget.recurringForm.yearMonth")}
                        name={yearMonthField.name}
                        options={monthOptions}
                        value={monthOptions.find((option) => option.value === String(yearMonthField.value)) ?? null}
                        onChange={(option) => option && yearMonthField.onChange(Number(option.value))}
                        onBlur={yearMonthField.onBlur}
                      />
                      <Select
                        label={t("budget.recurringForm.yearDay")}
                        name={yearDayField.name}
                        options={dayOptions}
                        value={dayOptions.find((option) => option.value === String(yearDayField.value)) ?? null}
                        onChange={(option) => option && yearDayField.onChange(Number(option.value))}
                        onBlur={yearDayField.onBlur}
                      />
                    </div>
                  )}

                  <div className={styles.grid}>
                    <FormSelect name="endType" label={t("budget.recurringForm.end")} options={endOptions} />
                    {values.endType === "until" && <FormDatePicker name="endDate" label={t("budget.recurringForm.endDate")} />}
                    {values.endType === "after" && (
                      <FormTextField
                        name="endCount"
                        type="number"
                        min={1}
                        max={999}
                        label={t("budget.recurringForm.endCount")}
                      />
                    )}
                  </div>

                  {preview && (
                    <div className={styles.preview} aria-live="polite">
                      <p className={styles.previewRule}>{preview.text}</p>
                      <p className={styles.previewNext}>
                        {preview.next
                          ? t("budget.recurringForm.nextDates", { dates: preview.next })
                          : t("budget.recurringForm.noDates")}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={close} disabled={isPending}>
                {t("budget.recurringForm.cancel")}
              </Button>
              <Button type="submit" variant="brand" isBusy={isPending} disabled={saveDisabled || (joining && !pick)}>
                {t(
                  joining
                    ? "budget.recurringForm.existing.save"
                    : recurring
                      ? "budget.recurringForm.saveEdit"
                      : "budget.recurringForm.save",
                )}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
};
