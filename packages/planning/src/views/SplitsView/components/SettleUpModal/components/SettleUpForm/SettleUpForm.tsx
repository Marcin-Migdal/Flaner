import { useAuth } from "@flaner/shared/context";
import { DEFAULT_CURRENCY } from "@flaner/shared/constants";
import { useCurrencyOptions } from "@flaner/shared/hooks";
import { fromMinorUnits, toast, toMinorUnits } from "@flaner/shared/utils";
import {
  Button,
  DialogFooter,
  FormDatePicker,
  FormMoneyInput,
  FormSelect,
  FormTextField,
} from "@flaner/ui-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import type { Settlement, SplitGroup } from "../../../../../../api/splits";
import { useCreateSettlementMutation } from "../../../../../../hooks/api/mutation";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import type { SplitGroupMember } from "../../../../../../hooks/useSplitGroupMembers";
import type { Debt } from "../../../../../../utils/debtSimplification";
import { getCreateSettlementSchema, type CreateSettlementFormData } from "../../../../../../utils/schemas";
import { getDebtKey, getMaxSettleAmount, getSettlementAmountError } from "../../../../../../utils/splitLedger";
import { DebtPicker, OTHER_PAYMENT } from "../DebtPicker";
import { settleUpFormStyles as styles } from "./SettleUpForm.styles";

export type SettleUpFormProps = {
  /** The debt to start with; without it the first one the user is part of. */
  initialDebt?: Debt;
  onClose: () => void;
  group: SplitGroup;
  members: SplitGroupMember[];
  getMember: (userId: string) => SplitGroupMember;
  getMemberName: (userId: string) => string;
  /** The group's open debts in display order (the user's first). */
  debts: Debt[];
  /** The group's settlements: pending ones count against the debt. */
  settlements: Settlement[];
};

export const SettleUpForm = ({
  initialDebt,
  onClose,
  group,
  members,
  getMember,
  getMemberName,
  debts,
  settlements,
}: SettleUpFormProps) => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  const currentUserId = user?.uid ?? "";
  const currencyOptions = useCurrencyOptions();
  const defaultCurrency = group.lastUsedCurrency || group.defaultCurrency || DEFAULT_CURRENCY;
  const { mutateAsync: createSettlement, isPending } = useCreateSettlementMutation();

  // What is still to pay: without the part that waits for a confirmation, and without debts that wait whole
  const openDebts = useMemo(
    () =>
      debts
        .map((debt) => ({
          ...debt,
          amount: getMaxSettleAmount(group, settlements, {
            payerId: debt.from,
            receiverId: debt.to,
            currency: debt.currency,
          }),
        }))
        .filter((debt) => debt.amount > 0),
    [debts, group, settlements],
  );

  const findDebt = (key: string) => openDebts.find((debt) => getDebtKey(debt) === key);
  const findOwnDebt = () => openDebts.find((debt) => debt.from === currentUserId || debt.to === currentUserId);

  /** The fields a picked debt fills in; no debt = "Other payment", started by the user. */
  const getPaymentValues = (debt: Debt | undefined) => ({
    payerId: debt?.from ?? currentUserId,
    receiverId: debt?.to ?? "",
    amount: debt && fromMinorUnits(debt.amount),
    currency: debt?.currency ?? defaultCurrency,
  });

  const [startDebt] = useState(() => (initialDebt && findDebt(getDebtKey(initialDebt))) ?? findOwnDebt());
  const [picked, setPicked] = useState(startDebt ? getDebtKey(startDebt) : OTHER_PAYMENT);
  const [openedVersion, setOpenedVersion] = useState(group.version ?? 0);

  const methods = useForm<CreateSettlementFormData>({
    resolver: zodResolver(getCreateSettlementSchema(t)),
    defaultValues: { ...getPaymentValues(startDebt), date: new Date(), note: "" },
  });
  const [payerId, receiverId, currency] = useWatch({
    control: methods.control,
    name: ["payerId", "receiverId", "currency"],
  });

  const currentVersion = group.version ?? 0;
  const isStale = currentVersion !== openedVersion;

  const memberOptions = useMemo(
    () =>
      members.map((member) => ({
        value: member.id,
        label: member.isCurrentUser ? t("splits.you") : member.name,
      })),
    [members, t],
  );

  const pick = (debt: Debt | undefined) => {
    setPicked(debt ? getDebtKey(debt) : OTHER_PAYMENT);
    // Date and note stay as typed
    methods.reset({ ...methods.getValues(), ...getPaymentValues(debt) });
  };

  const handleRefresh = () => {
    setOpenedVersion(currentVersion);
    if (picked !== OTHER_PAYMENT) {
      // A debt that is gone leaves an empty "Other payment": nobody else's debt gets picked behind the user's back
      pick(findDebt(picked));
      return;
    }
    const maxAmount = payerId && receiverId ? getMaxSettleAmount(group, settlements, { payerId, receiverId, currency }) : 0;
    if (maxAmount > 0) methods.setValue("amount", fromMinorUnits(maxAmount), { shouldValidate: true });
  };

  const onSubmit = async (data: CreateSettlementFormData) => {
    const amount = toMinorUnits(data.amount);
    const payment = { payerId: data.payerId, receiverId: data.receiverId, currency: data.currency, amount };
    const amountError = getSettlementAmountError(group, settlements, payment);
    if (amountError === "planning:errors.settlementAmountExceedsDebt") {
      methods.setError("amount", { type: "manual", message: t(amountError) });
      return;
    }
    if (amountError) {
      toast.attention(t(amountError));
      return;
    }

    try {
      await createSettlement(
        {
          groupId: group.id,
          data: {
            ...payment,
            date: format(data.date, "yyyy-MM-dd"),
            note: data.note.trim(),
            expectedVersion: openedVersion,
          },
        },
        { onSuccess: onClose },
      );
    } catch {
      // Handled by mutation's global onError toast
    }
  };

  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit(onSubmit)}>
        <div className={styles.body}>
          {isStale && (
            <div role="status" className={styles.stale}>
              <TriangleAlert aria-hidden="true" className={styles.staleIcon} />
              <span className={styles.staleText}>{t("splits.settleModal.staleWarning")}</span>
              <Button type="button" variant="outline" onClick={handleRefresh}>
                <RotateCcw aria-hidden="true" />
                {t("splits.settleModal.refreshAmount")}
              </Button>
            </div>
          )}

          <DebtPicker
            debts={openDebts}
            getMember={getMember}
            getMemberName={getMemberName}
            value={picked}
            onPickDebt={pick}
            onPickOther={() => pick(undefined)}
          />

          {picked === OTHER_PAYMENT && (
            <div className={styles.row}>
              <FormSelect
                name="payerId"
                label={t("splits.fields.payer")}
                options={memberOptions}
                isSearchable={memberOptions.length > 8}
              />
              <FormSelect
                name="receiverId"
                label={t("splits.fields.receiver")}
                options={memberOptions}
                isSearchable={memberOptions.length > 8}
              />
            </div>
          )}

          <FormMoneyInput
            // A mounted field falls back to its first value when it is reset to an empty one ("Other payment")
            key={picked}
            amountName="amount"
            currencyName="currency"
            label={t("splits.fields.amount")}
            currencyLabel={t("splits.fields.currency")}
            currencyOptions={currencyOptions}
          />

          <div className={styles.row}>
            <FormDatePicker name="date" label={t("splits.fields.date")} />
            <FormTextField name="note" label={t("splits.fields.note")} placeholder={t("splits.fields.optional")} />
          </div>

          {receiverId === currentUserId && <p className={styles.hint}>{t("splits.settleModal.instantHint")}</p>}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" size="xl" onClick={onClose} disabled={isPending}>
            {t("splits.actions.cancel")}
          </Button>
          <Button type="submit" size="xl" isBusy={isPending || methods.formState.isSubmitting}>
            {t("splits.settleModal.title")}
          </Button>
        </DialogFooter>
      </form>
    </FormProvider>
  );
};
