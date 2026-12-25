import { useAuth } from "@flaner/shared/context";
import { toast } from "@flaner/shared/utils";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormDatePicker,
  FormMoneyInput,
  FormSelect,
  FormTextField,
  type SelectOption,
} from "@flaner/ui-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { format, parseISO } from "date-fns";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { FormProvider, useForm, type DefaultValues } from "react-hook-form";
import {
  EXPENSE_CATEGORIES,
  type Expense,
  type ExpenseInput,
  type SplitGroup,
} from "../../../../api/splits";
import { useCreateExpenseMutation, useUpdateExpenseMutation } from "../../../../hooks/api/mutation";
import { useCurrencyOptions } from "@flaner/shared/hooks";
import { DEFAULT_CURRENCY } from "@flaner/shared/constants";
import { fromMinorUnits, splitEqually, toMinorUnits } from "@flaner/shared/utils";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { SplitGroupMember } from "../../../../hooks/useSplitGroupMembers";
import { EXPENSE_CATEGORY_ICONS } from "../../../../utils/expenseCategoryIcons";
import { getCreateExpenseSchema, type CreateExpenseFormData } from "../../../../utils/schemas";
import { expenseModalStyles as styles } from "./ExpenseModal.styles";
import { SplitEditor } from "./components/SplitEditor";

export type ExpenseModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: SplitGroup;
  members: SplitGroupMember[];
  expenseToEdit?: Expense | null;
  /** Start only: the field that chooses `group`. Another split group keeps what is typed, except its people and currency. */
  groupField?: ReactNode;
};

const buildDefaultValues = (
  expense: Expense | null | undefined,
  group: SplitGroup,
  currentUserId: string,
): DefaultValues<CreateExpenseFormData> => {
  if (expense) {
    const splitMap = new Map(expense.splits.map((s) => [s.userId, s.amount]));
    const participantIds = Array.from(new Set([...group.participants, ...expense.splits.map((s) => s.userId)]));

    return {
      title: expense.title,
      amount: fromMinorUnits(expense.amount),
      currency: expense.currency,
      category: expense.category,
      date: parseISO(expense.date),
      paidBy: expense.paidBy,
      splitType: expense.splitType || "equally",
      splits: participantIds.map((userId) => {
        const splitAmount = splitMap.get(userId);
        return {
          userId,
          included: splitAmount !== undefined,
          amount: splitAmount !== undefined ? fromMinorUnits(splitAmount) : undefined,
        };
      }),
    };
  }

  return {
    title: "",
    amount: undefined,
    currency: group.lastUsedCurrency || group.defaultCurrency || DEFAULT_CURRENCY,
    category: "general",
    date: new Date(),
    paidBy: currentUserId,
    splitType: "equally",
    splits: group.participants.map((userId) => ({
      userId,
      included: true,
      amount: undefined,
    })),
  };
};

export const ExpenseModal = ({ open, onOpenChange, group, members, expenseToEdit = null, groupField }: ExpenseModalProps) => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  const currentUserId = user?.uid ?? "";
  const isEdit = expenseToEdit !== null;

  const currencyOptions = useCurrencyOptions();
  const { mutateAsync: createExpense, isPending: isCreating } = useCreateExpenseMutation();
  const { mutateAsync: updateExpense, isPending: isUpdating } = useUpdateExpenseMutation();
  const isPending = isCreating || isUpdating;

  const methods = useForm<CreateExpenseFormData>({
    resolver: zodResolver(getCreateExpenseSchema(t)),
    defaultValues: buildDefaultValues(expenseToEdit, group, currentUserId),
  });

  /** The split group of the open form */
  const openGroupId = useRef<string>(undefined);
  useEffect(() => {
    if (!open) {
      openGroupId.current = undefined;
      return;
    }
    const isOtherGroup = openGroupId.current !== undefined && openGroupId.current !== group.id;
    openGroupId.current = group.id;
    const { title, amount, category, date } = methods.getValues();
    methods.reset({
      ...buildDefaultValues(expenseToEdit, group, currentUserId),
      ...(isOtherGroup && { title, amount, category, date }),
    });
  }, [open, expenseToEdit, group, currentUserId, methods]);

  const membersById = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);

  const memberOptions = useMemo(
    () =>
      members.map((member) => ({
        value: member.id,
        label: member.isCurrentUser ? t("splits.you") : member.name,
      })),
    [members, t],
  );

  const categoryOptions = useMemo(
    () =>
      EXPENSE_CATEGORIES.map((cat) => ({
        value: cat,
        label: t(`splits.categories.${cat}`),
      })),
    [t],
  );

  const onSubmit = async (data: CreateExpenseFormData) => {
    const totalMinor = toMinorUnits(data.amount);
    let splits: { userId: string; amount: number }[];

    if (data.splitType === "equally") {
      const includedIds = data.splits.filter((s) => s.included).map((s) => s.userId);
      splits = splitEqually(totalMinor, includedIds);
    } else {
      splits = data.splits
        .filter((s) => (s.amount ?? 0) > 0)
        .map((s) => ({
          userId: s.userId,
          amount: toMinorUnits(s.amount ?? 0),
        }));
    }

    const expenseInput: ExpenseInput = {
      title: data.title.trim(),
      amount: totalMinor,
      currency: data.currency,
      category: data.category,
      date: format(data.date, "yyyy-MM-dd"),
      paidBy: data.paidBy,
      splitType: data.splitType,
      splits,
    };

    if (expenseToEdit) {
      const isCreator = (expenseToEdit.createdBy || expenseToEdit.paidBy) === currentUserId;
      if (!isCreator) {
        toast.failure(t("errors.notAuthorizedToEditExpense"));
        return;
      }

      try {
        await updateExpense(
          {
            groupId: group.id,
            expenseId: expenseToEdit.id,
            data: expenseInput,
          },
          {
            onSuccess: () => onOpenChange(false),
          },
        );
      } catch {
        // Handled by mutation's global onError toast
      }
      return;
    }

    try {
      await createExpense(
        {
          groupId: group.id,
          data: expenseInput,
        },
        {
          onSuccess: () => onOpenChange(false),
        },
      );
    } catch {
      // Handled by mutation's global onError toast
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={styles.content}>
        <DialogHeader>
          <DialogTitle>{isEdit ? t("splits.expenseModal.editTitle") : t("splits.expenseModal.title")}</DialogTitle>
        </DialogHeader>

        <FormProvider {...methods}>
          <form onSubmit={methods.handleSubmit(onSubmit, (errors) => console.error("ExpenseForm validation errors:", errors))}>
            <div className={styles.body}>
              {groupField}
              <FormTextField
                name="title"
                label={t("splits.fields.title")}
                placeholder={t("splits.fields.title")}
              />

              <FormMoneyInput
                amountName="amount"
                currencyName="currency"
                label={t("splits.fields.amount")}
                currencyLabel={t("splits.fields.currency")}
                currencyOptions={currencyOptions}
              />

              <FormSelect
                name="category"
                label={t("splits.fields.category")}
                options={categoryOptions}
                formatOptionLabel={(option: SelectOption) => {
                  const category = EXPENSE_CATEGORIES.find((c) => c === option.value);
                  const Icon = category && EXPENSE_CATEGORY_ICONS[category];
                  return (
                    <div className={styles.categoryOption}>
                      {Icon && <Icon aria-hidden="true" className={styles.categoryIcon} />}
                      <span>{option.label}</span>
                    </div>
                  );
                }}
              />

              <div className={styles.row}>
                <FormSelect
                  name="paidBy"
                  label={t("splits.fields.paidBy")}
                  options={memberOptions}
                  isSearchable={memberOptions.length > 8}
                />
                <FormDatePicker name="date" label={t("splits.fields.date")} />
              </div>

              <SplitEditor membersById={membersById} />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="xl" onClick={() => onOpenChange(false)} disabled={isPending}>
                {t("splits.actions.cancel")}
              </Button>
              <Button type="submit" size="xl" isBusy={isPending || methods.formState.isSubmitting}>
                {isEdit ? t("splits.actions.save") : t("splits.actions.addExpense")}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
};
