import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  FieldLabel,
  FormKeywordListField,
  FormSwitch,
  HelpTooltip,
} from "@flaner/ui-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trash2 } from "lucide-react";
import { useId, useMemo } from "react";
import { FormProvider, useController, useForm, useWatch } from "react-hook-form";
import type { BudgetCategoryTree, BudgetRule } from "../../../../../../api/budget";
import { CategoryPicker } from "../../../../../../components/CategoryPicker";
import { useEditBudgetRuleMutation } from "../../../../../../hooks/api/mutation";
import { useBudgetWriteErrorToast } from "../../../../../../hooks/useBudgetWriteErrorToast";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import { cleanKeyword, letterWords, maskAccountNumber, ruleId } from "../../../../../../utils/categorizationRules";
import { getBudgetRuleSchema, type BudgetRuleFormData } from "../../../../../../utils/schemas";
import { ruleEditDialogStyles as styles } from "./RuleEditDialog.styles";

export type RuleEditDialogProps = {
  rule: BudgetRule;
  tree: BudgetCategoryTree;
  onClose: () => void;
  /** Disables saving and deleting (e.g. offline). */
  saveDisabled?: boolean;
  /** Adds a Delete button, which also closes the dialog. */
  onDelete?: (rule: BudgetRule) => void;
};

/** An account rule's payee keywords once its account is turned off: the cleaned payee. */
const prefilledKeywords = ({ account, payee, payeeKeywords }: BudgetRule) => {
  if (!account) return payeeKeywords;
  const keyword = cleanKeyword(payee ?? "");
  return keyword ? [keyword] : [];
};

/**
 * Edits a categorization rule: its category, its counterparty (the account number, which can be turned off in favour
 * of payee keywords and back on until saved, or the payee keywords) and its description keywords. Mount it per rule.
 */
export const RuleEditDialog = ({ rule, tree, onClose, saveDisabled, onDelete }: RuleEditDialogProps) => {
  const { t } = usePlanningTranslations();
  const showWriteError = useBudgetWriteErrorToast();
  const switchId = useId();
  const { mutateAsync: editRule, isPending } = useEditBudgetRuleMutation();

  const schema = useMemo(() => getBudgetRuleSchema(t), [t]);
  const methods = useForm<BudgetRuleFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      categoryId: rule.categoryId,
      matchByAccount: !!rule.account,
      payeeKeywords: prefilledKeywords(rule),
      descriptionKeywords: rule.descriptionKeywords,
    },
  });
  const { control, handleSubmit } = methods;
  const { field: categoryField } = useController({ control, name: "categoryId" });
  const matchByAccount = useWatch({ control, name: "matchByAccount" });

  const save = async ({ categoryId, payeeKeywords, descriptionKeywords, ...data }: BudgetRuleFormData) => {
    try {
      await editRule({
        ruleId: ruleId(rule),
        changes: {
          categoryId,
          descriptionKeywords,
          ...(data.matchByAccount ? {} : { account: false, payeeKeywords }),
        },
      });
      onClose();
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, {
          retry: () => void handleSubmit(save)(),
          fallbackKey: "toasts.budget.ruleSaveError",
        });
      }
    }
  };

  const typeLabel = t(`budget.rules.edit.types.${rule.type}`);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={styles.content}
        onEscapeKeyDown={(event) => {
          // Escape in a keyword being typed closes that field, not the dialog
          if (event.target instanceof Element && event.target.closest('[data-slot="keyword-draft"]')) {
            event.preventDefault();
          }
        }}
      >
        <DialogHeader className={styles.header}>
          <DialogTitle>{t("budget.rules.edit.title")}</DialogTitle>
          <DialogDescription>
            {rule.payee ? t("budget.rules.edit.learnedFrom", { type: typeLabel, payee: rule.payee }) : typeLabel}
          </DialogDescription>
        </DialogHeader>

        <FormProvider {...methods}>
          <form onSubmit={handleSubmit(save)} noValidate>
            <div className={styles.body}>
              <CategoryPicker
                tree={tree}
                subcategoriesOnly
                type={rule.type}
                label={t("budget.rules.columns.category")}
                value={categoryField.value}
                clearable={false}
                onChange={(categoryId) => categoryId && categoryField.onChange(categoryId)}
              />

              <div className={styles.counterparty}>
                {rule.account && (
                  <div className={styles.accountRow}>
                    <div className={styles.accountText}>
                      <div className={styles.accountLabel}>
                        <FieldLabel htmlFor={switchId}>{t("budget.rules.edit.matchByAccount")}</FieldLabel>
                        <HelpTooltip
                          label={t("budget.rules.edit.accountHelp.label")}
                          text={t(`budget.rules.edit.accountHelp.${matchByAccount ? "on" : "off"}`)}
                        />
                      </div>
                      <p className={styles.account}>
                        {[rule.payee, t("budget.rules.account", { number: maskAccountNumber(rule.account) })]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <FormSwitch<BudgetRuleFormData, "matchByAccount">
                      name="matchByAccount"
                      id={switchId}
                      className={styles.switch}
                    />
                  </div>
                )}
                {!matchByAccount && (
                  <FormKeywordListField<BudgetRuleFormData, "payeeKeywords">
                    name="payeeKeywords"
                    label={t("budget.rules.payeeKeywords")}
                    help={{ label: t("budget.rules.edit.payeeHelp.label"), text: t("budget.rules.edit.payeeHelp.text") }}
                    emptyText={t("budget.rules.edit.noPayeeKeywords")}
                    normalize={letterWords}
                  />
                )}
              </div>

              <FormKeywordListField<BudgetRuleFormData, "descriptionKeywords">
                name="descriptionKeywords"
                label={t("budget.rules.descriptionContains")}
                help={{
                  label: t("budget.rules.edit.descriptionHelp.label"),
                  text: t("budget.rules.edit.descriptionHelp.text"),
                }}
                emptyText={t("budget.rules.anyDescription")}
                normalize={letterWords}
              />
            </div>

            <div className={styles.footer}>
              {onDelete && (
                <Button
                  type="button"
                  variant="destructive"
                  className={styles.delete}
                  disabled={saveDisabled || isPending}
                  onClick={() => {
                    onDelete(rule);
                    onClose();
                  }}
                >
                  <Trash2 aria-hidden="true" />
                  {t("budget.actions.delete")}
                </Button>
              )}
              <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
                {t("budget.actions.cancel")}
              </Button>
              <Button type="submit" variant="brand" isBusy={isPending} disabled={saveDisabled}>
                {t("budget.rules.edit.save")}
              </Button>
            </div>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
};
