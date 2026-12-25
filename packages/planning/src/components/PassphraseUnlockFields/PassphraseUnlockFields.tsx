import { FormCheckbox, FormTextField } from "@flaner/ui-components";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import type { BudgetUnlockFormData } from "../../utils/schemas";

/** The passphrase and "Remember this device", inside the form of `usePassphraseUnlock`. */
export const PassphraseUnlockFields = () => {
  const { t } = usePlanningTranslations();
  return (
    <>
      <FormTextField<BudgetUnlockFormData>
        name="passphrase"
        type="password"
        autoComplete="current-password"
        label={t("budget.unlock.label")}
      />
      <FormCheckbox<BudgetUnlockFormData>
        name="remember"
        label={t("budget.unlock.remember")}
        description={t("budget.unlock.rememberHint")}
      />
    </>
  );
};
