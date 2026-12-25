import type { WidgetProps } from "@flaner/shared/types";
import { cn } from "@flaner/shared/utils";
import { Badge, OverflowTooltip } from "@flaner/ui-components";
import { parseISO } from "date-fns";
import { Check, ChevronRight } from "lucide-react";
import { Link } from "react-router";
import type { BudgetAccount, BudgetCategoryTree, BudgetMonth, BudgetTransaction } from "../../api/budget";
import { useGetBudgetCategoriesQuery } from "../../hooks/api/query/useGetBudgetCategoriesQuery";
import { useBudgetWidgetMonth } from "../../hooks/useBudgetWidgetMonth";
import { useIsWide } from "../../hooks/useIsWide";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { resolveTransactionCategory, signedAmount } from "../../utils/monthLedger";
import { splitRest } from "../../utils/splitOffs";
import { absoluteTransactionsHref } from "../../utils/transactionFilters";
import { BudgetAmount, BudgetAmountGroup } from "../BudgetAmounts";
import { BudgetWidget, budgetWidgetMeta, NoTransactions } from "../BudgetWidget";
import { TransactionIcon } from "../TransactionIcon";
import {
  budgetTransactionsWidgetStyles as styles,
  reviewVariants,
  rowLinkVariants,
  rowVariants,
  transactionListVariants,
} from "./BudgetTransactionsWidget.styles";

const META = budgetWidgetMeta("budget-transactions");

/** `table`: a line of columns; `list`: two lines beside the icon; `narrow`: two lines alone */
type Layout = "table" | "list" | "narrow";

// In rem, drawn by BudgetTransactionsWidget.styles.ts
const REVIEW_HEIGHT: Record<Layout, number> = { table: 2.5, list: 3, narrow: 3 };
const ROW_HEIGHT: Record<Layout, number> = { table: 2.25, list: 3, narrow: 2.75 };

/** Width of the content in rem from which the small widget has the icons (a frame of 300 px) and the large one the columns */
const WIDE_FROM = { small: 16.625, medium: 0, large: 26 };

const getLayout = (size: NonNullable<WidgetProps["size"]>, isWide: boolean): Layout => {
  if (size === "small") return isWide ? "list" : "narrow";
  return size === "medium" || isWide ? "table" : "list";
};

type ReviewProps = { count: number; month: BudgetMonth; layout: Layout };

/** How many of the month's transactions are unconfirmed, exactly the ones the link lists. */
const Review = ({ count, month, layout }: ReviewProps) => {
  const { t } = usePlanningTranslations();
  const label = t(count > 0 ? "budgetTransactionsWidget.toReview" : "budgetTransactionsWidget.allReviewed");
  const text = (
    <OverflowTooltip content={label}>
      <span className={styles.reviewLabel}>{label}</span>
    </OverflowTooltip>
  );

  if (count === 0) {
    return (
      <p className={reviewVariants({ layout, isDone: true })}>
        <Check aria-hidden="true" className={styles.reviewCheck} />
        {text}
      </p>
    );
  }
  return (
    <Link
      to={absoluteTransactionsHref(month, { status: "unconfirmed" })}
      // The whole number, which the badge may shorten
      aria-label={`${label} ${count}`}
      className={reviewVariants({ layout, isDone: false })}
    >
      {text}
      <Badge shape="count" variant="solid-danger">
        {count > 99 ? "99+" : count}
      </Badge>
      <ChevronRight aria-hidden="true" className={styles.reviewChevron} />
    </Link>
  );
};

/** What the transaction counts itself, as in the Transactions list */
const amountOf = (transaction: BudgetTransaction) => signedAmount(transaction.type, splitRest(transaction));

type RowProps = {
  transaction: BudgetTransaction;
  accounts: BudgetAccount[];
  categories: BudgetCategoryTree;
  layout: Layout;
  isLarge: boolean;
};

const Row = ({ transaction, accounts, categories, layout, isLarge }: RowProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { payee, confirmed, type, currency } = transaction;
  const resolved = resolveTransactionCategory(categories, transaction);
  const category = (resolved?.subcategory ?? resolved?.category)?.name ?? t("budget.transactionList.uncategorized");
  const account = accounts.find(({ id }) => id === transaction.accountId)?.name ?? "";
  const date = new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "short" }).format(parseISO(transaction.date));

  const withTooltip = (text: string, className: string) => (
    <OverflowTooltip content={text}>
      <span className={className}>{text}</span>
    </OverflowTooltip>
  );
  const amount = (
    <span className={styles.amount}>
      <BudgetAmount value={amountOf(transaction)} currency={currency} tone={type === "income" ? "income" : "default"} />
    </span>
  );

  switch (layout) {
    case "table":
      return (
        <>
          <span className={styles.date}>{date}</span>
          <TransactionIcon size="sm" resolved={resolved} confirmed={confirmed} />
          {withTooltip(payee, styles.payee)}
          {isLarge && withTooltip(category, styles.text)}
          {isLarge && withTooltip(account, cn(styles.text, styles.accountCell))}
          {amount}
        </>
      );
    case "list":
      return (
        <>
          <TransactionIcon resolved={resolved} confirmed={confirmed} />
          <span className={styles.lines}>
            <span className={styles.line}>
              {withTooltip(payee, cn(styles.payee, styles.linePayee))}
              {amount}
            </span>
            <span className={styles.line}>
              {withTooltip(`${date} · ${category}`, styles.meta)}
              {isLarge && withTooltip(account, styles.lineAccount)}
            </span>
          </span>
        </>
      );
    case "narrow":
      return (
        <>
          {withTooltip(payee, styles.payee)}
          <span className={styles.line}>
            {withTooltip(date, cn(styles.date, styles.narrowDate))}
            {amount}
          </span>
        </>
      );
  }
};

type LatestProps = Required<Pick<WidgetProps, "size" | "contentHeight">> &
  Pick<RowProps, "accounts" | "categories"> & {
    month: BudgetMonth;
    /** The newest first */
    transactions: BudgetTransaction[];
  };

const Latest = ({ size, contentHeight, month, transactions, accounts, categories }: LatestProps) => {
  const { ref, isWide } = useIsWide(WIDE_FROM[size]);
  const layout = getLayout(size, isWide);
  const isLarge = size === "large";
  // Only whole rows, so nothing is cut or scrolls
  const capacity = Math.max(1, Math.floor((contentHeight - REVIEW_HEIGHT[layout]) / ROW_HEIGHT[layout]));
  const shown = transactions.slice(0, capacity);
  const href = absoluteTransactionsHref(month);

  return (
    <div ref={ref}>
      <Review count={transactions.filter(({ confirmed }) => !confirmed).length} month={month} layout={layout} />
      {/* Another layout has other room for the amounts: measured anew */}
      <BudgetAmountGroup key={layout} amounts={shown.map(amountOf)}>
        <ul className={transactionListVariants({ layout, isLarge })}>
          {shown.map((transaction) => (
            <li key={transaction.id} className={rowVariants({ layout })}>
              <Link to={href} className={rowLinkVariants({ layout })}>
                <Row transaction={transaction} accounts={accounts} categories={categories} layout={layout} isLarge={isLarge} />
              </Link>
            </li>
          ))}
        </ul>
      </BudgetAmountGroup>
    </div>
  );
};

type ContentProps = Required<Pick<WidgetProps, "size" | "contentHeight" | "skeleton" | "isOffline">>;

const Content = ({ size, contentHeight, skeleton, isOffline }: ContentProps) => {
  const { month, monthName, data } = useBudgetWidgetMonth(META, isOffline);
  const { data: categories, error } = useGetBudgetCategoriesQuery({ meta: META });

  if (!categories && error) throw error;
  if (categories === null) throw new Error("The budget has no categories");
  if (!data || !categories) return skeleton;

  const transactions = data.ledger.days.flatMap((day) => day.transactions);
  if (transactions.length === 0) return <NoTransactions monthName={monthName} />;
  return (
    <Latest
      size={size}
      contentHeight={contentHeight}
      month={month}
      transactions={transactions}
      accounts={data.accounts}
      categories={categories}
    />
  );
};

/** The Budget's latest transactions of this month on Start (loaded by core through the `./BudgetTransactionsWidget` expose). */
export const BudgetTransactionsWidget = ({
  size = "medium",
  contentHeight = 0,
  skeleton = null,
  isOffline = false,
  onHeaderChange,
}: WidgetProps) => (
  <BudgetWidget meta={META} skeleton={skeleton} onHeaderChange={onHeaderChange}>
    <Content size={size} contentHeight={contentHeight} skeleton={skeleton} isOffline={isOffline} />
  </BudgetWidget>
);

export default BudgetTransactionsWidget;
