import { useAuth } from "@flaner/shared/context";
import { useCurrencyOptions } from "@flaner/shared/hooks";
import {
  Badge,
  Button,
  Card,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  ListItem,
  LoadingFallback,
  Select,
  type SelectOption,
} from "@flaner/ui-components";
import { Eye, EyeOff, MoreHorizontal, Pencil, Plus, Star, Trash2, Users, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import type { BudgetAccount } from "../../../../api/budget";
import {
  useSetBudgetMainCurrencyMutation,
  useSetMainBudgetAccountMutation,
  useUpdateBudgetAccountMutation,
} from "../../../../hooks/api/mutation";
import {
  useGetBudgetAccountsQuery,
  useGetBudgetAccountsWithTransactionsQuery,
  useGetBudgetProfileQuery,
} from "../../../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../../../hooks/useBudgetWriteErrorToast";
import { useIsOnline } from "../../../../hooks/useIsOnline";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { sortBudgetAccounts } from "../../../../utils/sortBudgetAccounts";
import { BudgetAccountDialog } from "../BudgetAccountDialog";
import { BudgetAccountMembersPanel } from "../BudgetAccountMembersPanel";
import { DeleteBudgetAccountDialog } from "../DeleteBudgetAccountDialog";
import { budgetAccountsSectionStyles as styles } from "./BudgetAccountsSection.styles";

const showCode = (option: SelectOption, { context }: { context: string }) =>
  context === "value" ? option.value : option.label;

/** A menu item's label; disabled for a Co-owner, with the reason under it. */
const OwnerOnlyLabel = ({ label, disabled }: { label: string; disabled: boolean }) => {
  const { t } = usePlanningTranslations();
  if (!disabled) return label;
  return (
    <span className={styles.menuLabel}>
      {label}
      <span className={styles.menuReason}>{t("budget.accounts.ownerOnly")}</span>
    </span>
  );
};

/** The open account dialog: add, or edit the given account. */
type AccountDialog = { mode: "add" } | { mode: "edit"; account: BudgetAccount };

/**
 * Settings → Accounts & security: the accounts (main first, then alphabetical) with add, edit, make main,
 * hide / show and delete, and the main currency (locked once any transaction exists).
 */
export const BudgetAccountsSection = () => {
  const { t, i18n } = usePlanningTranslations();
  const { user } = useAuth();
  const currencyOptions = useCurrencyOptions();
  const isOnline = useIsOnline();
  const showWriteError = useBudgetWriteErrorToast();

  const profile = useGetBudgetProfileQuery();
  const accounts = useGetBudgetAccountsQuery();
  const withTransactions = useGetBudgetAccountsWithTransactionsQuery(accounts.data);
  const { mutateAsync: updateAccount } = useUpdateBudgetAccountMutation();
  const { mutateAsync: setMainAccount } = useSetMainBudgetAccountMutation();
  const { mutateAsync: setMainCurrency, isPending: isSettingCurrency } = useSetBudgetMainCurrencyMutation();

  const [dialog, setDialog] = useState<AccountDialog | null>(null);
  const [toDelete, setToDelete] = useState<BudgetAccount | null>(null);
  const [membersOf, setMembersOf] = useState<BudgetAccount | null>(null);

  const mainAccountId = profile.data?.mainAccountId ?? "";
  const sorted = useMemo(
    () => sortBudgetAccounts(accounts.data ?? [], mainAccountId, i18n.language),
    [accounts.data, mainAccountId, i18n.language],
  );
  const usedAccountIds = new Set(withTransactions.data ?? []);
  // Every member of a shared account uses the same main currency
  const sharesAccount = sorted.some((account) => account.shared);
  // Unknown until loaded: locked, so nothing is offered that may turn out impossible
  const mainCurrencyLocked = !withTransactions.isSuccess || usedAccountIds.size > 0 || sharesAccount;

  const run = async (write: () => Promise<void>) => {
    try {
      await write();
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, { retry: () => void run(write), fallbackKey: "toasts.budget.accountSaveError" });
      }
    }
  };
  const setHidden = (account: BudgetAccount, hidden: boolean) =>
    run(() => updateAccount({ accountId: account.id, changes: { hidden } }));

  if (profile.isPending || accounts.isPending) return <LoadingFallback />;
  if (profile.isError || accounts.isError || !profile.data) {
    return <EmptyState title={t("errors.fetchError", { ns: "common" })} />;
  }

  const mainCurrency = profile.data.mainCurrency;

  return (
    <section className={styles.root} aria-labelledby="budget-accounts-title">
      <div className={styles.header}>
        <h2 id="budget-accounts-title" className={styles.title}>
          {t("budget.accounts.title")}
        </h2>
        <Button variant="outline" onClick={() => setDialog({ mode: "add" })} disabled={!isOnline}>
          <Plus aria-hidden="true" />
          {t("budget.accounts.add")}
        </Button>
      </div>

      <Card padding="none">
        <ul className={styles.list}>
          {sorted.map((account) => {
            const isMain = account.id === mainAccountId;
            // A Co-owner may make the account main and hide it for themselves; the rest is the Account owner's
            const ownerOnly = account.ownerId !== user?.uid;
            const ownerName = account.members.find(({ uid }) => uid === account.ownerId)?.username ?? "";
            return (
              <ListItem
                key={account.id}
                asChild
                leading={account.shared ? <Users aria-hidden="true" /> : <Wallet aria-hidden="true" />}
                title={
                  <span className={styles.nameLine}>
                    <span className={styles.name}>{account.name}</span>
                    {isMain && (
                      <Badge variant="brand" size="md">
                        {t("budget.accounts.main")}
                      </Badge>
                    )}
                    {account.shared && (
                      <Badge variant="info" shape="tag" size="md">
                        <Users aria-hidden="true" />
                        {t("budget.accounts.shared")}
                      </Badge>
                    )}
                    {account.hidden && (
                      <Badge variant="neutral" size="md">
                        {t("budget.accounts.hidden")}
                      </Badge>
                    )}
                  </span>
                }
                description={
                  account.shared
                    ? t(ownerOnly ? "budget.accounts.ownerName" : "budget.accounts.ownerYou", {
                        currency: account.defaultCurrency,
                        name: ownerName,
                      })
                    : account.defaultCurrency
                }
                trailing={
                  <span className={styles.actions}>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={t("budget.members.open", { name: account.name })}
                      onClick={() => setMembersOf(account)}
                    >
                      <Users aria-hidden="true" />
                      <span className={styles.membersLabel}>{t("budget.members.button")}</span>
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t("budget.accounts.actions", { name: account.name })}
                          disabled={!isOnline}
                        >
                          <MoreHorizontal aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className={styles.menu}>
                        <DropdownMenuItem disabled={ownerOnly} onClick={() => setDialog({ mode: "edit", account })}>
                          <Pencil aria-hidden="true" />
                          <OwnerOnlyLabel label={t("budget.accounts.edit")} disabled={ownerOnly} />
                        </DropdownMenuItem>
                        {/* The main account is never hidden or deleted, and a hidden account never made main */}
                        {!isMain && (
                          <>
                            {!account.hidden && (
                              <DropdownMenuItem onClick={() => void run(() => setMainAccount(account.id))}>
                                <Star aria-hidden="true" />
                                {t("budget.accounts.makeMain")}
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem onClick={() => void setHidden(account, !account.hidden)}>
                              {account.hidden ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
                              {account.shared
                                ? t(account.hidden ? "budget.accounts.showForYou" : "budget.accounts.hideForYou")
                                : t(account.hidden ? "budget.accounts.show" : "budget.accounts.hide")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className={styles.destructiveItem}
                              disabled={ownerOnly}
                              onClick={() => setToDelete(account)}
                            >
                              <Trash2 aria-hidden="true" />
                              <OwnerOnlyLabel label={t("budget.accounts.delete.action")} disabled={ownerOnly} />
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </span>
                }
              >
                <li />
              </ListItem>
            );
          })}
        </ul>
      </Card>
      <p className={styles.footnote}>{t("budget.accounts.hiddenHint")}</p>
      <p className={styles.footnote}>{t("budget.accounts.sharedHint")}</p>

      <Card className={styles.currencyCard}>
        <Select
          label={t("budget.accounts.mainCurrency.label")}
          description={t(
            sharesAccount
              ? "budget.accounts.mainCurrency.lockedShared"
              : mainCurrencyLocked
                ? "budget.accounts.mainCurrency.locked"
                : "budget.accounts.mainCurrency.editable",
          )}
          options={currencyOptions}
          value={currencyOptions.find(({ value }) => value === mainCurrency) ?? null}
          formatOptionLabel={showCode}
          onChange={(option) => {
            if (option && option.value !== mainCurrency) void run(() => setMainCurrency(option.value));
          }}
          disabled={mainCurrencyLocked || !isOnline || isSettingCurrency}
        />
      </Card>

      <BudgetAccountDialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
        account={dialog?.mode === "edit" ? dialog.account : undefined}
        defaultCurrency={mainCurrency}
        currencyLocked={dialog?.mode === "edit" && (!withTransactions.isSuccess || usedAccountIds.has(dialog.account.id))}
        saveDisabled={!isOnline}
      />
      <BudgetAccountMembersPanel account={membersOf} onClose={() => setMembersOf(null)} actionsDisabled={!isOnline} />
      <DeleteBudgetAccountDialog
        account={toDelete}
        onClose={() => setToDelete(null)}
        onHide={(account) => {
          setToDelete(null);
          void setHidden(account, true);
        }}
        actionsDisabled={!isOnline}
      />
    </section>
  );
};
