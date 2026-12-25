import { useAuth } from "@flaner/shared/context";
import type { SplitGroup } from "../../../../api/splits";
import { useGetGroupSettlementsQuery } from "../../../../hooks/api/query";
import { useSplitGroupMembers } from "../../../../hooks/useSplitGroupMembers";
import { useSyncSplitGroupFeed } from "../../../../hooks/useSyncSplitGroupFeed";
import type { Debt } from "../../../../utils/debtSimplification";
import { getActiveDebts, sortDebtsForUser } from "../../../../utils/splitLedger";
import { SettleUpForm } from "../../../../views/SplitsView/components/SettleUpModal/components/SettleUpForm";
import { SplitGroupUnavailable } from "../../../SplitGroupUnavailable";

type GroupSettlementProps = {
  group: SplitGroup;
  initialDebt?: Debt;
  onClose: () => void;
};

/** The payment form of Splits with what the split group's page gives it there. Mount it with `key={group.id}`. */
export const GroupSettlement = ({ group, initialDebt, onClose }: GroupSettlementProps) => {
  const { user } = useAuth();
  const { members, getMember, getMemberName, isLoading } = useSplitGroupMembers(group);
  const { data: settlements = [], isFetchedAfterMount } = useGetGroupSettlementsQuery(group);
  useSyncSplitGroupFeed(group);

  // The form fills itself in once, so it needs the fresh settlements: pending ones count against the debt
  if (isLoading || !isFetchedAfterMount) return <SplitGroupUnavailable isMissing={false} />;

  return (
    <SettleUpForm
      initialDebt={initialDebt}
      onClose={onClose}
      group={group}
      members={members}
      getMember={getMember}
      getMemberName={getMemberName}
      debts={sortDebtsForUser(getActiveDebts(group), user?.uid ?? "", group.defaultCurrency)}
      settlements={settlements}
    />
  );
};
