import { Button } from "@flaner/ui-components";
import { FormProvider } from "react-hook-form";
import type { LockedBudget, UnlockedBudget } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { PassphraseUnlockFields, usePassphraseUnlock } from "../../../PassphraseUnlockFields";
import { passphraseUnlockFormStyles as styles } from "./PassphraseUnlockForm.styles";

export type PassphraseUnlockFormProps = {
  locked: LockedBudget;
  onUnlock: (budget: UnlockedBudget, remember: boolean) => Promise<void>;
  onUseRecoveryKey: () => void;
};

export const PassphraseUnlockForm = ({ locked, onUnlock, onUseRecoveryKey }: PassphraseUnlockFormProps) => {
  const { t } = usePlanningTranslations();
  const { methods, onSubmit } = usePassphraseUnlock(locked, onUnlock);

  return (
    <FormProvider {...methods}>
      <form onSubmit={onSubmit} noValidate className={styles.form}>
        <PassphraseUnlockFields />
        <Button type="submit" variant="brand" className={styles.submit} isBusy={methods.formState.isSubmitting}>
          {t("budget.unlock.submit")}
        </Button>
        <Button type="button" variant="link" className={styles.switch} onClick={onUseRecoveryKey}>
          {t("budget.unlock.useRecoveryKey")}
        </Button>
      </form>
    </FormProvider>
  );
};
