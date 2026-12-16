import { Alert, AlertDescription, AlertTitle, Button } from "@flaner/ui-components";
import { ArrowRight, Users } from "lucide-react";
import { useState } from "react";
import { useGetBudgetInvitationsQuery } from "../../hooks/api/query";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { BudgetInvitationDialog } from "../BudgetInvitationDialog";
import { budgetInvitationsBannerStyles as styles } from "./BudgetInvitationsBanner.styles";

/** One banner per pending Account invitation, under each Budget page's header; Review opens the invitation dialog. */
export const BudgetInvitationsBanner = () => {
  const { t } = usePlanningTranslations();
  const { data: invitations = [] } = useGetBudgetInvitationsQuery();
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  if (invitations.length === 0) return null;
  return (
    <div className={styles.root}>
      {invitations.map(({ accountId, name, inviter }) => (
        <Alert key={accountId} role="status" className={styles.banner}>
          <Users aria-hidden="true" />
          <AlertTitle className={styles.title}>
            {t("budget.invitation.banner", { inviter: inviter.username, name })}
          </AlertTitle>
          <AlertDescription className={styles.action}>
            <Button variant="outline" size="sm" onClick={() => setReviewingId(accountId)}>
              {t("budget.invitation.review")}
              <ArrowRight aria-hidden="true" />
            </Button>
          </AlertDescription>
        </Alert>
      ))}
      <BudgetInvitationDialog
        invitation={invitations.find(({ accountId }) => accountId === reviewingId) ?? null}
        onClose={() => setReviewingId(null)}
      />
    </div>
  );
};
