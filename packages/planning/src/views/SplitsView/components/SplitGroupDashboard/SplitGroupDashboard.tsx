import { useAuth } from "@flaner/shared/context";
import { Badge, Tabs, TabsContent, TabsList, TabsTrigger } from "@flaner/ui-components";
import { useMemo, useState } from "react";
import type { Expense, SplitGroup } from "../../../../api/splits";
import { useGetGroupExpensesQuery, useGetGroupSettlementsQuery } from "../../../../hooks/api/query";
import { useSplitGroupMembers } from "../../../../hooks/useSplitGroupMembers";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { useSyncSplitGroupFeed } from "../../../../hooks/useSyncSplitGroupFeed";
import type { Debt } from "../../../../utils/debtSimplification";
import { getActiveDebts, getUserStanding, sortDebtsForUser } from "../../../../utils/splitLedger";
import { BalanceCard } from "../BalanceCard/BalanceCard";
import { BalancesTab } from "../BalancesTab/BalancesTab";
import { CurrencyConversionBanner } from "../CurrencyConversionBanner/CurrencyConversionBanner";
import { ExpenseModal } from "../ExpenseModal/ExpenseModal";
import { ExpensesTab } from "../ExpensesTab/ExpensesTab";
import { SettlementsTab } from "../SettlementsTab/SettlementsTab";
import { SettleUpModal } from "../SettleUpModal/SettleUpModal";
import { SimplifyDebtsSwitch } from "../SimplifyDebtsSwitch/SimplifyDebtsSwitch";
import { SplitGroupActions } from "../SplitGroupActions/SplitGroupActions";
import { SplitGroupHeader } from "../SplitGroupHeader/SplitGroupHeader";
import { simplifySwitchVariants, splitGroupDashboardStyles as styles } from "./SplitGroupDashboard.styles";

type ExpenseModalState = { mode: "create" } | { mode: "edit"; expense: Expense } | null;
/** The "Record a payment" dialog; `debt` is the one picked in the balances. */
type SettleUpState = { debt?: Debt } | null;

export type SplitGroupDashboardProps = {
  group: SplitGroup;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

/** One split group: header, balance and the Expenses / Payments / Balances tabs. Mount it with `key={group.id}`. */
export const SplitGroupDashboard = ({ group, onBack, onEdit, onDelete }: SplitGroupDashboardProps) => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  const currentUserId = user?.uid ?? "";
  const isOwner = group.createdBy === currentUserId;

  const [tab, setTab] = useState("expenses");
  const [expenseModal, setExpenseModal] = useState<ExpenseModalState>(null);
  const [settleUp, setSettleUp] = useState<SettleUpState>(null);

  const { members, getMember, getMemberName, isLoading: isMembersLoading } = useSplitGroupMembers(group);
  const { data: expenses = [], isLoading: isExpensesLoading } = useGetGroupExpensesQuery(group);
  const { data: settlements = [], isLoading: isSettlementsLoading } = useGetGroupSettlementsQuery(group);
  useSyncSplitGroupFeed(group);

  const standing = useMemo(() => getUserStanding(group, currentUserId), [group, currentUserId]);
  const debts = useMemo(
    () => sortDebtsForUser(getActiveDebts(group), currentUserId, group.defaultCurrency),
    [group, currentUserId],
  );
  const toConfirmCount = settlements.filter(
    (settlement) => settlement.status === "pending" && settlement.receiverId === currentUserId,
  ).length;

  return (
    <div className={styles.root}>
      <div className={styles.scrollArea}>
        <SplitGroupHeader
          group={group}
          members={members}
          isMembersLoading={isMembersLoading}
          isOwner={isOwner}
          onBack={onBack}
          onEdit={onEdit}
          onDelete={onDelete}
        />

        <CurrencyConversionBanner group={group} className={styles.section} />

        <div className={styles.section}>
          <BalanceCard
            currentUserId={currentUserId}
            defaultCurrency={group.defaultCurrency}
            standing={standing}
            totalSpent={group.totalSpent}
            getMemberName={getMemberName}
          />
        </div>

        <SplitGroupActions
          besideMenu={isOwner}
          onAddExpense={() => setExpenseModal({ mode: "create" })}
          onSettleUp={() => setSettleUp({})}
        />

        <Tabs value={tab} onValueChange={setTab} className={styles.tabs}>
          <div className={styles.tabsBar}>
            <TabsList className={styles.tabsList}>
              <TabsTrigger value="expenses" className={styles.tabsTrigger}>
                {t("splits.tabs.expenses")}
              </TabsTrigger>
              <TabsTrigger value="payments" className={styles.tabsTrigger}>
                {t("splits.tabs.payments")}
                {toConfirmCount > 0 && (
                  <Badge
                    variant="solid-danger"
                    shape="count"
                    size="sm"
                    role="img"
                    aria-label={t("splits.settlements.toConfirm", { count: toConfirmCount })}
                  >
                    {toConfirmCount}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="balances" className={styles.tabsTrigger}>
                {t("splits.tabs.balances")}
              </TabsTrigger>
            </TabsList>
            <SimplifyDebtsSwitch group={group} className={simplifySwitchVariants({ onBalancesTab: tab === "balances" })} />
          </div>

          <TabsContent value="expenses" forceMount className={styles.expenses}>
            <ExpensesTab
              group={group}
              members={members}
              expenses={expenses}
              isLoading={isExpensesLoading}
              getMemberName={getMemberName}
              onEditExpense={(expense) => setExpenseModal({ mode: "edit", expense })}
            />
          </TabsContent>

          <TabsContent value="payments">
            <SettlementsTab
              group={group}
              settlements={settlements}
              isLoading={isSettlementsLoading}
              getMember={getMember}
              getMemberName={getMemberName}
            />
          </TabsContent>

          <TabsContent value="balances">
            <BalancesTab
              group={group}
              members={members}
              settlements={settlements}
              debts={debts}
              getMember={getMember}
              getMemberName={getMemberName}
              onSettleDebt={(debt) => setSettleUp({ debt })}
            />
          </TabsContent>
        </Tabs>
      </div>

      <ExpenseModal
        open={expenseModal !== null}
        onOpenChange={(open) => {
          if (!open) setExpenseModal(null);
        }}
        group={group}
        members={members}
        expenseToEdit={expenseModal?.mode === "edit" ? expenseModal.expense : null}
      />

      <SettleUpModal
        open={settleUp !== null}
        initialDebt={settleUp?.debt}
        onClose={() => setSettleUp(null)}
        group={group}
        members={members}
        getMember={getMember}
        getMemberName={getMemberName}
        debts={debts}
        settlements={settlements}
      />
    </div>
  );
};
