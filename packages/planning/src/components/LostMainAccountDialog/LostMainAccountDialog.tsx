import { useCurrencyOptions } from "@flaner/shared/hooks";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormSelect,
  FormTextField,
  ListItem,
  type SelectOption,
} from "@flaner/ui-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm } from "react-hook-form";
import { useAddBudgetAccountMutation, useSetMainBudgetAccountMutation } from "../../hooks/api/mutation";
import { useGetBudgetAccountsQuery, useGetBudgetProfileQuery } from "../../hooks/api/query";
import { useBudgetWriteErrorToast } from "../../hooks/useBudgetWriteErrorToast";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { getBudgetAccountSchema, type BudgetAccountFormData } from "../../utils/schemas";
import { lostMainAccountDialogStyles as styles } from "./LostMainAccountDialog.styles";

const showCode = (option: SelectOption, { context }: { context: string }) =>
  context === "value" ? option.value : option.label;

/**
 * Asks for a new main account when the main one is gone (a shared account the user left or was removed from, ADR 0003
 * §7): pick one of the visible accounts, or create one, onboarding-style, when none is left. Cannot be dismissed
 * (controlled, no `onOpenChange`).
 */
export const LostMainAccountDialog = () => {
  const { t } = usePlanningTranslations();
  const currencyOptions = useCurrencyOptions();
  const showWriteError = useBudgetWriteErrorToast();
  const accounts = useGetBudgetAccountsQuery();
  const profile = useGetBudgetProfileQuery();
  const setMain = useSetMainBudgetAccountMutation();
  const addAccount = useAddBudgetAccountMutation();
  const isPending = setMain.isPending || addAccount.isPending;

  const mainCurrency = profile.data?.mainCurrency ?? "";
  const methods = useForm<BudgetAccountFormData>({
    resolver: zodResolver(getBudgetAccountSchema(t)),
    values: { name: "", defaultCurrency: mainCurrency },
  });

  const lost =
    accounts.isSuccess &&
    profile.isSuccess &&
    profile.data !== null &&
    !accounts.data.some(({ id }) => id === profile.data?.mainAccountId);
  if (!lost) return null;
  const candidates = accounts.data.filter(({ hidden }) => !hidden);

  const makeMain = async (accountId: string) => {
    try {
      await setMain.mutateAsync(accountId);
    } catch (error) {
      if (error instanceof Error) showWriteError(error, { retry: () => void makeMain(accountId), fallbackKey: "toasts.budget.accountSaveError" });
    }
  };

  const create = async (data: BudgetAccountFormData) => {
    const created = await addAccount.mutateAsync(data).catch((error: Error) => {
      showWriteError(error, { retry: () => void create(data), fallbackKey: "toasts.budget.accountSaveError" });
      return null;
    });
    // `makeMain` reports its own error (a retry then only makes the account main)
    if (created) await makeMain(created.id);
  };

  return (
    <Dialog open>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("budget.lostMain.title")}</DialogTitle>
          <DialogDescription>
            {t(candidates.length > 0 ? "budget.lostMain.description" : "budget.lostMain.createDescription")}
          </DialogDescription>
        </DialogHeader>
        {candidates.length > 0 ? (
          <ul className={styles.list}>
            {candidates.map((account) => (
              <ListItem
                key={account.id}
                asChild
                title={account.name}
                description={account.defaultCurrency}
                trailing={
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isPending}
                    aria-label={t("budget.lostMain.makeMainFor", { name: account.name })}
                    onClick={() => void makeMain(account.id)}
                  >
                    {t("budget.lostMain.makeMain")}
                  </Button>
                }
              >
                <li />
              </ListItem>
            ))}
          </ul>
        ) : (
          <FormProvider {...methods}>
            <form onSubmit={methods.handleSubmit(create)} noValidate className={styles.form}>
              <FormTextField<BudgetAccountFormData>
                name="name"
                label={t("budget.accounts.form.name")}
                placeholder={t("budget.onboarding.account.namePlaceholder")}
                autoComplete="off"
              />
              <FormSelect<BudgetAccountFormData>
                name="defaultCurrency"
                label={t("budget.accounts.form.currency")}
                options={currencyOptions}
                formatOptionLabel={showCode}
              />
              <DialogFooter>
                <Button type="submit" variant="brand" isBusy={isPending}>
                  {t("budget.lostMain.create")}
                </Button>
              </DialogFooter>
            </form>
          </FormProvider>
        )}
      </DialogContent>
    </Dialog>
  );
};
