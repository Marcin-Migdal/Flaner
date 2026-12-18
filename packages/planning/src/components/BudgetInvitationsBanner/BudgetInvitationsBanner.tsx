import { InvitationList, InvitationRow } from "@flaner/ui-components";
import { PiggyBank } from "lucide-react";
import { useState } from "react";
import { useGetBudgetInvitationsQuery } from "../../hooks/api/query";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { BudgetInvitationDialog } from "../BudgetInvitationDialog";
import { budgetInvitationsBannerStyles as styles } from "./BudgetInvitationsBanner.styles";

/** Pending Account invitations under each Budget page's header; "Check" opens the terms first, so there is no "Accept all". */
export const BudgetInvitationsBanner = () => {
  const { t, i18n } = usePlanningTranslations();
  const { data: invitations = [] } = useGetBudgetInvitationsQuery();
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  if (invitations.length === 0) return null;
  return (
    <div className={styles.root}>
      <InvitationList label={t("budget.invitation.listLabel", { count: invitations.length })} count={invitations.length}>
        {invitations.map(({ accountId, name, inviter, createdAt }) => (
          <InvitationRow
            key={accountId}
            kind="review"
            name={name}
            meta={t("budget.invitation.listMeta", {
              inviter: inviter.username,
              date: new Date(createdAt).toLocaleDateString(i18n.language),
            })}
            leading={
              <span className={styles.tile}>
                <PiggyBank aria-hidden="true" />
              </span>
            }
            onReview={() => setReviewingId(accountId)}
          />
        ))}
      </InvitationList>
      <p className={styles.hint}>{t("budget.invitation.reviewHint")}</p>
      <BudgetInvitationDialog
        invitation={invitations.find(({ accountId }) => accountId === reviewingId) ?? null}
        onClose={() => setReviewingId(null)}
      />
    </div>
  );
};
