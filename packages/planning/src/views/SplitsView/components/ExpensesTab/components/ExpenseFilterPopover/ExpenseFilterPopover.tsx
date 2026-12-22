import { useIsMobile } from "@flaner/shared/hooks";
import {
  Badge,
  Button,
  DatePicker,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@flaner/ui-components";
import { format, parseISO } from "date-fns";
import { ListFilter } from "lucide-react";
import { useRef, useState } from "react";
import { EXPENSE_CATEGORIES } from "../../../../../../api/splits";
import type { SplitGroupMember } from "../../../../../../hooks/useSplitGroupMembers";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import {
  expenseFilterPopoverStyles as styles,
  scopeButtonVariants,
} from "./ExpenseFilterPopover.styles";
import {
  countActiveFilters,
  DEFAULT_EXPENSE_FILTERS,
  type ExpenseFilters,
} from "./types";

export type ExpenseFilterPopoverProps = {
  filters: ExpenseFilters;
  onApply: (newFilters: ExpenseFilters) => void;
  members: SplitGroupMember[];
};

export const ExpenseFilterPopover = ({
  filters,
  onApply,
  members,
}: ExpenseFilterPopoverProps) => {
  const { t } = usePlanningTranslations();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ExpenseFilters>(filters);
  const [dateFromOpen, setDateFromOpen] = useState(false);
  const [dateToOpen, setDateToOpen] = useState(false);
  const dateToRef = useRef<HTMLButtonElement | null>(null);
  const isMobile = useIsMobile();

  const handleOpenChange = (isOpen: boolean) => {
    if (isOpen) setDraft(filters);
    setDateFromOpen(false);
    setDateToOpen(false);
    setOpen(isOpen);
  };

  const activeCount = countActiveFilters(filters);

  const handleApply = () => {
    onApply(draft);
    setDateFromOpen(false);
    setDateToOpen(false);
    setOpen(false);
  };

  const handleResetDraft = () => {
    setDraft(DEFAULT_EXPENSE_FILTERS);
    setDateFromOpen(false);
    setDateToOpen(false);
  };

  const handleDateFromChange = (date: Date | undefined) => {
    if (!date) {
      setDateFromOpen(false);
      return;
    }
    const formatted = format(date, "yyyy-MM-dd");
    if (draft.dateFrom === formatted) {
      setDateFromOpen(false);
      return;
    }
    setDraft((prev) => {
      const isEndEarlier = prev.dateTo && prev.dateTo < formatted;
      return {
        ...prev,
        dateFrom: formatted,
        dateTo: isEndEarlier ? null : prev.dateTo,
      };
    });
    setDateFromOpen(false);
    setDateToOpen(true);
    setTimeout(() => {
      dateToRef.current?.focus();
    }, 50);
  };

  const handleDateToChange = (date: Date | undefined) => {
    if (!date) {
      setDateToOpen(false);
      return;
    }
    const formatted = format(date, "yyyy-MM-dd");
    if (draft.dateTo === formatted) {
      setDateToOpen(false);
      return;
    }
    setDraft((prev) => ({
      ...prev,
      dateTo: formatted,
    }));
    setDateToOpen(false);
  };

  const handleClearDateFrom = () => {
    setDraft((prev) => ({ ...prev, dateFrom: null }));
    setDateFromOpen(false);
  };

  const handleClearDateTo = () => {
    setDraft((prev) => ({ ...prev, dateTo: null }));
    setDateToOpen(false);
  };

  const triggerButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={styles.trigger}
      aria-label={t("splits.filters.title")}
      title={t("splits.filters.title")}
    >
      <ListFilter aria-hidden="true" />
      {activeCount > 0 && (
        <Badge variant="solid" shape="count" size="sm" className={styles.triggerCount}>
          {activeCount}
        </Badge>
      )}
    </Button>
  );

  const fields = (
    <>
      {/* 1. Scope / Involvement */}
      <div className={styles.fieldGroup}>
        <span className={styles.fieldLabel}>{t("splits.filters.scope")}</span>
        <div className={styles.scopeGrid}>
          {(
            [
              { value: "all", label: t("splits.filters.scopeAll") },
              { value: "paid_by_me", label: t("splits.filters.scopePaidByMe") },
              { value: "my_share", label: t("splits.filters.scopeMyShare") },
            ] as const
          ).map((scopeOption) => (
            <button
              key={scopeOption.value}
              type="button"
              className={scopeButtonVariants({ active: draft.scope === scopeOption.value })}
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  scope: scopeOption.value,
                }))
              }
            >
              {scopeOption.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2. Payer */}
      <div className={styles.fieldGroup}>
        <label className={styles.fieldLabel} htmlFor="expense-filter-payer">
          {t("splits.filters.payer")}
        </label>
        <select
          id="expense-filter-payer"
          value={draft.payerId ?? ""}
          onChange={(e) =>
            setDraft((prev) => ({
              ...prev,
              payerId: e.target.value ? e.target.value : null,
            }))
          }
          className={styles.selectInput}
        >
          <option value="" className={styles.selectOption}>
            {t("splits.filters.allPayers")}
          </option>
          {members.map((member) => (
            <option key={member.id} value={member.id} className={styles.selectOption}>
              {member.name}
            </option>
          ))}
        </select>
      </div>

      {/* 3. Category */}
      <div className={styles.fieldGroup}>
        <label className={styles.fieldLabel} htmlFor="expense-filter-category">
          {t("splits.filters.category")}
        </label>
        <select
          id="expense-filter-category"
          value={draft.category ?? ""}
          onChange={(e) =>
            setDraft((prev) => ({
              ...prev,
              category: EXPENSE_CATEGORIES.find((c) => c === e.target.value) ?? null,
            }))
          }
          className={styles.selectInput}
        >
          <option value="" className={styles.selectOption}>
            {t("splits.filters.allCategories")}
          </option>
          {EXPENSE_CATEGORIES.map((category) => (
            <option key={category} value={category} className={styles.selectOption}>
              {t(`splits.categories.${category}`)}
            </option>
          ))}
        </select>
      </div>

      {/* 4. Date Range */}
      <div className={styles.fieldGroup}>
        <div className={styles.dateRow}>
          <div className={styles.dateField}>
            <div className={styles.dateLabelRow}>
              <span className={styles.dateLabel}>{t("splits.filters.dateFrom")}</span>
              {draft.dateFrom && (
                <button
                  type="button"
                  onClick={handleClearDateFrom}
                  className={styles.dateClear}
                >
                  {t("splits.filters.clear")}
                </button>
              )}
            </div>
            <DatePicker
              value={draft.dateFrom ? parseISO(draft.dateFrom) : undefined}
              onChange={handleDateFromChange}
              open={dateFromOpen}
              onOpenChange={setDateFromOpen}
              dateFormat="dd.MM.yyyy"
              buttonClassName={styles.datePickerButton}
            />
          </div>
          <div className={styles.dateField}>
            <div className={styles.dateLabelRow}>
              <span className={styles.dateLabel}>{t("splits.filters.dateTo")}</span>
              {draft.dateTo && (
                <button
                  type="button"
                  onClick={handleClearDateTo}
                  className={styles.dateClear}
                >
                  {t("splits.filters.clear")}
                </button>
              )}
            </div>
            <DatePicker
              ref={dateToRef}
              value={draft.dateTo ? parseISO(draft.dateTo) : undefined}
              onChange={handleDateToChange}
              open={dateToOpen}
              onOpenChange={setDateToOpen}
              dateFormat="dd.MM.yyyy"
              buttonClassName={styles.datePickerButton}
            />
          </div>
        </div>
      </div>
    </>
  );

  const buttons = (
    <>
      <Button type="button" variant="outline" size={isMobile ? "xl" : "md"} onClick={handleResetDraft}>
        {t("splits.filters.reset")}
      </Button>
      <Button type="button" size={isMobile ? "xl" : "md"} onClick={handleApply}>
        {t("splits.filters.apply")}
      </Button>
    </>
  );

  if (isMobile) {
    return (
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger asChild>{triggerButton}</DialogTrigger>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t("splits.filters.title")}</DialogTitle>
          </DialogHeader>
          <div className={styles.fields}>{fields}</div>
          <DialogFooter>{buttons}</DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className={styles.popoverContent}>
        <span className={styles.title}>{t("splits.filters.title")}</span>
        <div className={styles.fields}>{fields}</div>
        <div className={styles.footer}>{buttons}</div>
      </PopoverContent>
    </Popover>
  );
};
