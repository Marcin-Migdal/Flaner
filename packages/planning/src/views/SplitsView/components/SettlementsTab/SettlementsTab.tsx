import { useAuth } from "@flaner/shared/context";
import { useMoneyFormatter } from "@flaner/shared/hooks";
import { ConfirmationPopup, EmptyState, Skeleton } from "@flaner/ui-components";
import { HandCoins } from "lucide-react";
import { useMemo, useState } from "react";
import type { Settlement, SplitGroup } from "../../../../api/splits";
import { useConfirmSettlementMutation, useDeleteSettlementMutation } from "../../../../hooks/api/mutation";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { SplitGroupMember } from "../../../../hooks/useSplitGroupMembers";
import { SplitsPanel } from "../SplitsPanel";
import { SettlementRow } from "./components/SettlementRow";
import { settlementsTabStyles as styles } from "./SettlementsTab.styles";

const SKELETON_COUNT = 3;

/** A payment waiting for the user's answer is rejected; any other one is deleted. Both remove it. */
type PendingRemoval = { settlement: Settlement; isRejection: boolean };

export type SettlementsTabProps = {
  group: SplitGroup;
  settlements: Settlement[];
  isLoading: boolean;
  getMember: (userId: string) => SplitGroupMember;
  getMemberName: (userId: string) => string;
};

/** Every payment of the group in one list, newest first; the ones waiting for the user are answered in their row. */
export const SettlementsTab = ({ group, settlements, isLoading, getMember, getMemberName }: SettlementsTabProps) => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  const { format } = useMoneyFormatter();
  const currentUserId = user?.uid ?? "";

  const [removal, setRemoval] = useState<PendingRemoval | null>(null);
  const { mutateAsync: deleteSettlement, isPending: isDeleting } = useDeleteSettlementMutation();
  const { mutate: confirmSettlement, isPending: isConfirming } = useConfirmSettlementMutation();

  const sortedSettlements = useMemo(
    () => [...settlements].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [settlements],
  );

  const handleConfirmRemoval = async () => {
    if (!removal) return;
    try {
      await deleteSettlement(
        { groupId: group.id, settlementId: removal.settlement.id },
        { onSuccess: () => setRemoval(null) },
      );
    } catch {
      // Handled by mutation's global onError toast
    }
  };

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className={styles.skeletons}>
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <Skeleton key={index} className={styles.skeleton} />
          ))}
        </div>
      );
    }

    if (settlements.length === 0) {
      return (
        <EmptyState
          icon={<HandCoins aria-hidden="true" />}
          title={t("splits.settlements.emptyTitle")}
          description={t("splits.settlements.emptyDesc")}
        />
      );
    }

    return (
      <ul className={styles.list}>
        {sortedSettlements.map((settlement) => (
          <SettlementRow
            key={settlement.id}
            settlement={settlement}
            currentUserId={currentUserId}
            getMember={getMember}
            getMemberName={getMemberName}
            // A second answer would go out with an outdated group version
            isBusy={isConfirming}
            onConfirm={() =>
              confirmSettlement({ groupId: group.id, settlementId: settlement.id, expectedVersion: group.version })
            }
            onReject={() => setRemoval({ settlement, isRejection: true })}
            onDelete={() => setRemoval({ settlement, isRejection: false })}
          />
        ))}
      </ul>
    );
  };

  return (
    <>
      <SplitsPanel title={t("splits.settlements.title", { count: settlements.length })}>{renderContent()}</SplitsPanel>

      <ConfirmationPopup
        open={removal !== null}
        onOpenChange={(open) => {
          if (!open) setRemoval(null);
        }}
        title={removal?.isRejection ? t("splits.settlements.rejectTitle") : t("splits.settlements.deleteTitle")}
        description={
          removal?.isRejection
            ? t("splits.settlements.rejectDesc", {
                name: getMemberName(removal.settlement.payerId),
                amount: format(removal.settlement.amount, removal.settlement.currency),
              })
            : t("splits.settlements.deleteDesc")
        }
        confirmLabel={removal?.isRejection ? t("splits.settlements.rejectAction") : t("splits.actions.delete")}
        cancelLabel={t("splits.actions.cancel")}
        onConfirm={handleConfirmRemoval}
        isConfirming={isDeleting}
        variant="destructive"
      />
    </>
  );
};
