import {
  Button,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  IconTextField,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@flaner/ui-components";
import { CircleHelp, Landmark, ListFilter, Search, X } from "lucide-react";
import type { BudgetAccount, BudgetCategoryTree } from "../../../../api/budget";
import { CategoryFilterMenu } from "../../../../components/CategoryFilterMenu";
import { FilterMenu, keepOpen, pickedLabel, toggleId } from "../../../../components/FilterMenu";
import { SharedAccountMarker } from "../../../../components/SharedAccountMarker";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import {
  DEFAULT_TRANSACTION_FILTERS,
  TRANSACTION_DIRECTIONS,
  TRANSACTION_RELEVANCES,
  TRANSACTION_STATUSES,
  hasActiveTransactionFilters,
  oneOf,
  type TransactionFilters,
} from "../../../../utils/transactionFilters";
import { budgetTransactionFiltersStyles as styles } from "./BudgetTransactionFilters.styles";

// The list's selection key (the row checks Ctrl or ⌘), named as this system names it
const SELECT_KEY = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘" : "Ctrl";

export type BudgetTransactionFiltersProps = {
  filters: TransactionFilters;
  onChange: (filters: TransactionFilters) => void;
  accounts: BudgetAccount[];
  categories: BudgetCategoryTree;
  /** Off on the Recurring tab, which filters by search and accounts only. */
  withCategoryAndType?: boolean;
};


/** Search, Accounts, Categories and the combined Type filter (Direction · Status · Relevance) of the Transactions list. */
export const BudgetTransactionFilters = ({
  filters,
  onChange,
  accounts,
  categories,
  withCategoryAndType = true,
}: BudgetTransactionFiltersProps) => {
  const { t } = usePlanningTranslations();
  const set = (patch: Partial<TransactionFilters>) => onChange({ ...filters, ...patch });
  // Hidden accounts stay out of the list entirely, so they are not offered here; shared ones come after the private
  const visibleAccounts = accounts
    .filter((account) => !account.hidden)
    .sort((a, b) => Number(a.shared) - Number(b.shared));
  const typeCount = (["direction", "status", "relevance"] as const).filter(
    (key) => filters[key] !== DEFAULT_TRANSACTION_FILTERS[key],
  ).length;


  return (
    <div className={styles.root} role="group" aria-label={t("budget.transactionFilters.label")}>
      {/* A search button that opens into the field; it stays open while it holds a query */}
      <IconTextField
        type="search"
        size="lg"
        icon={<Search aria-hidden="true" />}
        aria-label={t("budget.transactionFilters.search")}
        placeholder={t("budget.transactionFilters.search")}
        isExpanded={filters.search ? true : undefined}
        isClearable
        onClear={() => set({ search: "" })}
        value={filters.search}
        onChange={(event) => set({ search: event.target.value })}
      />

      {visibleAccounts.length > 1 && (
        <FilterMenu
          icon={<Landmark aria-hidden="true" />}
          label={pickedLabel(
            filters.accountIds,
            (id) => visibleAccounts.find((account) => account.id === id)?.name,
            t("budget.transactionFilters.allAccounts"),
            t("budget.transactionFilters.accounts"),
          )}
          count={filters.accountIds.length > 1 ? filters.accountIds.length : 0}
        >
          {visibleAccounts.map((account) => (
            <DropdownMenuCheckboxItem
              key={account.id}
              checked={filters.accountIds.includes(account.id)}
              onCheckedChange={() => set({ accountIds: toggleId(filters.accountIds, account.id) })}
              onSelect={keepOpen}
            >
              {account.name}
              <SharedAccountMarker account={account} interactive={false} />
            </DropdownMenuCheckboxItem>
          ))}
        </FilterMenu>
      )}

      {withCategoryAndType && (
        <>
          <CategoryFilterMenu
            categories={categories}
            value={filters.categoryIds}
            onChange={(categoryIds) => set({ categoryIds })}
          />

          <FilterMenu
            icon={<ListFilter aria-hidden="true" />}
            label={t("budget.transactionFilters.typeValue", {
              value: t(`budget.transactionFilters.relevances.${filters.relevance}`),
            })}
            count={typeCount}
          >
            <DropdownMenuLabel>{t("budget.transactionFilters.direction")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={filters.direction}
              onValueChange={(value) => set({ direction: oneOf(TRANSACTION_DIRECTIONS, value, filters.direction) })}
            >
              {TRANSACTION_DIRECTIONS.map((value) => (
                <DropdownMenuRadioItem key={value} value={value} onSelect={keepOpen}>
                  {t(`budget.transactionFilters.directions.${value}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>{t("budget.transactionFilters.status")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={filters.status}
              onValueChange={(value) => set({ status: oneOf(TRANSACTION_STATUSES, value, filters.status) })}
            >
              {TRANSACTION_STATUSES.map((value) => (
                <DropdownMenuRadioItem key={value} value={value} onSelect={keepOpen}>
                  {t(`budget.transactionFilters.statuses.${value}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>{t("budget.transactionFilters.relevance")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={filters.relevance}
              onValueChange={(value) => set({ relevance: oneOf(TRANSACTION_RELEVANCES, value, filters.relevance) })}
            >
              {TRANSACTION_RELEVANCES.map((value) => (
                <DropdownMenuRadioItem key={value} value={value} onSelect={keepOpen}>
                  {t(`budget.transactionFilters.relevances.${value}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </FilterMenu>
        </>
      )}

      {hasActiveTransactionFilters(filters) && (
        <Button type="button" variant="ghost" size="lg" onClick={() => onChange(DEFAULT_TRANSACTION_FILTERS)}>
          <X aria-hidden="true" />
          {t("budget.transactionFilters.clear")}
        </Button>
      )}

      {withCategoryAndType && (
        // How to select several transactions (Ctrl / ⌘, Shift, long-press): nothing on screen says it otherwise
        <TooltipProvider delayDuration={300}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="ghost" size="icon-lg" aria-label={t("budget.transactionFilters.selectionHelpLabel")}>
                <CircleHelp aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <dl className={styles.help}>
                <dt>
                  <kbd className={styles.key}>{SELECT_KEY}</kbd> + {t("budget.transactionFilters.selectionClick")}
                </dt>
                <dd>{t("budget.transactionFilters.selectionToggle")}</dd>
                <dt>
                  <kbd className={styles.key}>Shift</kbd> + {t("budget.transactionFilters.selectionClick")}
                </dt>
                <dd>{t("budget.transactionFilters.selectionRange")}</dd>
              </dl>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}
    </div>
  );
};
