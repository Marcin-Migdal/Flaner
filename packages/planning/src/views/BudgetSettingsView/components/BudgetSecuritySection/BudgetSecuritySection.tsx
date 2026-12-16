import { useAuth } from "@flaner/shared/context";
import { useIsMobile } from "@flaner/shared/hooks";
import { Button, Card, CardHeader, HelpTooltip } from "@flaner/ui-components";
import { cn } from "@flaner/shared/utils";
import { FileJson, KeyRound, Lock, ShieldCheck, TriangleAlert } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ResetBudgetDialog } from "../../../../components/ResetBudgetDialog";
import { useBudgetSession } from "../../../../context/BudgetContext";
import { budgetKeys } from "../../../../hooks/api/queryKeys";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { forgetBudget } from "../../../../utils/budgetDevice";
import { BudgetBackupActions } from "../BudgetBackupActions";
import { ChangePassphraseDialog } from "../ChangePassphraseDialog";
import { NewRecoveryKeyDialog } from "../NewRecoveryKeyDialog";
import { budgetSecuritySectionStyles as styles } from "./BudgetSecuritySection.styles";

type Dialog = "changePassphrase" | "recoveryKey" | "reset";

type RowProps = { icon: ReactNode; title: string; description: string; action: ReactNode; danger?: boolean };

const Row = ({ icon, title, description, action, danger = false }: RowProps) => (
  <li className={cn(styles.row, danger && styles.dangerRow)}>
    <span className={cn(styles.icon, danger && styles.dangerIcon)}>{icon}</span>
    <div className={styles.text}>
      <h3 className={styles.rowTitle}>{title}</h3>
      <p className={styles.rowDescription}>{description}</p>
    </div>
    <div className={cn(styles.action, danger && styles.dangerAction)}>{action}</div>
  </li>
);

/**
 * Settings, Accounts & security tab: Security (change passphrase, new recovery key, Lock budget, categories and rules
 * backup) and Danger zone (Reset budget).
 */
export const BudgetSecuritySection = () => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  // Short button names on a phone: the row's title already says what they act on
  const isMobile = useIsMobile();
  const { budget, setBudget } = useBudgetSession();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const dialogProps = (name: Dialog) => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => setDialog(open ? name : null),
  });

  const lock = async () => {
    // Storage blocked: nothing was remembered, so dropping the key from memory is enough
    if (user) await forgetBudget(user.uid).catch(reportError);
    setBudget(null);
    // Decrypted budget data must not outlive the key; the stored (still locked) keys stay for the unlock screen
    queryClient.removeQueries({ queryKey: budgetKeys.all, predicate: ({ queryKey }) => queryKey[1] !== "locked" });
  };

  return (
    <div className={styles.root}>
      <Card role="region" aria-labelledby="budget-security-title">
        <CardHeader>
          <div className={styles.titleLine}>
            <h2 id="budget-security-title" className={styles.title}>
              {t("budget.security.title")}
            </h2>
            <HelpTooltip
              label={t("budget.actions.moreAbout", { title: t("budget.security.title") })}
              text={t("budget.security.description")}
            />
          </div>
        </CardHeader>
        <ul className={styles.list}>
          <Row
            icon={<KeyRound aria-hidden="true" />}
            title={t("budget.security.changePassphrase.title")}
            description={t("budget.security.changePassphrase.description")}
            action={
              <Button variant="outline" onClick={() => setDialog("changePassphrase")}>
                {t("budget.security.changePassphrase.action")}
              </Button>
            }
          />
          <Row
            icon={<ShieldCheck aria-hidden="true" />}
            title={t("budget.security.recoveryKey.title")}
            description={t("budget.security.recoveryKey.description")}
            action={
              <Button variant="outline" onClick={() => setDialog("recoveryKey")}>
                {t(isMobile ? "budget.security.recoveryKey.actionShort" : "budget.security.recoveryKey.action")}
              </Button>
            }
          />
          <Row
            icon={<Lock aria-hidden="true" />}
            title={t("budget.security.lock.title")}
            description={t("budget.security.lock.description")}
            action={
              <Button variant="outline" onClick={lock}>
                <Lock aria-hidden="true" />
                {t(isMobile ? "budget.security.lock.actionShort" : "budget.security.lock.action")}
              </Button>
            }
          />
          <Row
            icon={<FileJson aria-hidden="true" />}
            title={t("budget.security.backup.title")}
            description={t("budget.security.backup.description")}
            // Reads and writes the unlocked budget: gone the moment Lock budget drops its key
            action={budget && <BudgetBackupActions />}
          />
        </ul>
      </Card>
      <Card role="region" aria-labelledby="budget-danger-title">
        <h2 id="budget-danger-title" className={styles.title}>
          {t("budget.security.dangerZone")}
        </h2>
        <ul className={styles.list}>
          <Row
            danger
            icon={<TriangleAlert aria-hidden="true" />}
            title={t("budget.security.reset.title")}
            description={t("budget.security.reset.description")}
            action={
              <Button variant="destructive" className={styles.dangerButton} onClick={() => setDialog("reset")}>
                {t("budget.security.reset.action")}
              </Button>
            }
          />
        </ul>
      </Card>
      <ChangePassphraseDialog {...dialogProps("changePassphrase")} />
      <NewRecoveryKeyDialog {...dialogProps("recoveryKey")} />
      <ResetBudgetDialog {...dialogProps("reset")} />
    </div>
  );
};
