import { useAuth } from "@flaner/shared/context";
import type { WidgetProps } from "@flaner/shared/types";
import { toast } from "@flaner/shared/utils";
import { buttonVariants, EmptyState } from "@flaner/ui-components";
import { keepPreviousData } from "@tanstack/react-query";
import { CircleCheck, Wallet } from "lucide-react";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { Link } from "react-router";
import {
  useGetEventParticipantsProfilesQuery,
  useGetPendingSettlementsRealtimeQuery,
  useGetUserSplitGroupsRealtimeQuery,
} from "../../hooks/api/query";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { getDebtKey, getPendingAmount } from "../../utils/splitLedger";
import { SPLITS_QUERY_OPTIONS } from "../../utils/splitsQueryOptions";
import type { AddSettlementFormProps } from "../AddSettlementForm";
import { AmountTotal } from "./components/AmountTotal";
import { GroupRow } from "./components/GroupRow";
import { PersonRow } from "./components/PersonRow";
import { canShowPeople, fitGroups } from "./fitGroups";
import { getSplitsOverview, type UserDebt } from "./getSplitsOverview";
import { splitsGroupVariants, splitsWidgetStyles as styles } from "./SplitsWidget.styles";

// In rem, drawn by SplitsWidget.styles.ts (`totals`)
const TOTALS_HEIGHT = { wide: 3.5, narrow: 6.75 };
/** Medium shows the people in each split group from this height; large always does */
const PEOPLE_FROM_ROWS = 4;

type SplitsContentProps = WidgetProps & { onSettle: (groupId: string, debt: UserDebt) => void };

const SplitsContent = ({
  size = "medium",
  rows = 0,
  contentHeight = 0,
  skeleton = null,
  isOffline = false,
  onHeaderChange,
  onSettle,
}: SplitsContentProps) => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  const userId = user?.uid ?? "";
  const { data, error } = useGetUserSplitGroupsRealtimeQuery(SPLITS_QUERY_OPTIONS);
  const { owes, isOwed, mainCurrency, groups } = useMemo(() => getSplitsOverview(data ?? [], userId), [data, userId]);

  const isSmall = size === "small";
  const height = contentHeight - TOTALS_HEIGHT.wide;
  const withPeople = !isSmall && (size === "large" || rows >= PEOPLE_FROM_ROWS) && canShowPeople(height);
  const listed = isSmall ? [] : groups;
  const fit = fitGroups(listed, height, withPeople);
  const narrowFit = fitGroups(listed, contentHeight - TOTALS_HEIGHT.narrow, withPeople);

  const isAllShown = fit.length === listed.length && (!withPeople || listed.every(({ debts }, index) => debts.length === fit[index]));
  const allCount = isAllShown ? undefined : listed.length;
  useEffect(() => {
    onHeaderChange?.(allCount === undefined ? {} : { allCount });
  }, [allCount, onHeaderChange]);

  const shownDebts = groups.flatMap(({ debts }, index) => debts.slice(0, fit[index] ?? 0));
  const peopleIds = [...new Set(shownDebts.map(({ personId }) => personId))];
  const { data: profiles, isPending, isPlaceholderData } = useGetEventParticipantsProfilesQuery(peopleIds, {
    ...SPLITS_QUERY_OPTIONS,
    placeholderData: keepPreviousData,
  });
  const { data: pendingSettlements = [], isPending: isPendingUnknown } = useGetPendingSettlementsRealtimeQuery({
    ...SPLITS_QUERY_OPTIONS,
    // Only the user's own debts can wait for somebody's confirmation
    enabled: shownDebts.some(({ isOwn }) => isOwn),
  });

  if (!data && error) throw error;
  // Offline, no split groups at all may only mean that none are saved on this device
  if (!data || (isOffline && data.length === 0)) return skeleton;

  if (data.length === 0) {
    const goToSplits = (
      <Link to="/planning/splits" className={buttonVariants({ variant: "outline" })}>
        {t("splitsWidget.goToSplits")}
      </Link>
    );
    return <EmptyState size="compact" icon={<Wallet aria-hidden="true" />} title={t("splitsWidget.none")} action={goToSplits} />;
  }
  if (groups.length === 0) {
    return <EmptyState size="compact" icon={<CircleCheck aria-hidden="true" />} title={t("splitsWidget.allSettled")} />;
  }

  return (
    <>
      <div className={styles.totals}>
        <AmountTotal kind="owes" amounts={owes} emptyCurrency={mainCurrency} />
        <AmountTotal kind="isOwed" amounts={isOwed} emptyCurrency={mainCurrency} />
      </div>
      {fit.length > 0 && (
        <ul className={styles.groups}>
          {groups.slice(0, fit.length).map((group, groupIndex) => (
            <li key={group.id} className={splitsGroupVariants({ isWideOnly: groupIndex >= narrowFit.length })}>
              <GroupRow group={group} isHeading={withPeople} />
              {withPeople && (
                <ul>
                  {group.debts.slice(0, fit[groupIndex]).map((debt, index) => {
                    const profile = profiles?.find(({ id }) => id === debt.personId);
                    const settlements = pendingSettlements.filter(({ groupId }) => groupId === group.id);
                    const pair = { payerId: debt.from, receiverId: debt.to, currency: debt.currency };
                    const isWaiting = debt.isOwn && getPendingAmount(settlements, pair) > 0;
                    const canSettle = debt.isOwn && !isWaiting && !isPendingUnknown;
                    return (
                      <li
                        key={getDebtKey(debt)}
                        className={splitsGroupVariants({ isWideOnly: index >= (narrowFit[groupIndex] ?? 0) })}
                      >
                        <PersonRow
                          groupId={group.id}
                          debt={debt}
                          name={profile?.name ?? (isPending || isPlaceholderData ? undefined : t("splits.unknownUser"))}
                          avatarUrl={profile?.avatarUrl}
                          isWaiting={isWaiting}
                          onSettle={canSettle ? () => onSettle(group.id, debt) : undefined}
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

/** Splits on Start: what the user owes and is owed (loaded by core through the `./SplitsWidget` expose). */
export const SplitsWidget = (props: WidgetProps) => {
  const { t } = usePlanningTranslations();
  // The form is heavy, so it loads on the first click. It stays mounted whatever the widget shows: the debt may
  // disappear while the user fills it in
  const [Form, setForm] = useState<ComponentType<AddSettlementFormProps> | null>(null);
  const [settled, setSettled] = useState<{ groupId: string; debt: UserDebt }>();
  const [isFormOpen, setIsFormOpen] = useState(false);

  const openForm = async (groupId: string, debt: UserDebt) => {
    try {
      const { AddSettlementForm } = await import("../AddSettlementForm");
      setForm(() => AddSettlementForm);
      setSettled({ groupId, debt });
      setIsFormOpen(true);
    } catch {
      toast.failure(t("splitsWidget.formFailed"));
    }
  };

  return (
    <>
      <SplitsContent {...props} onSettle={(groupId, debt) => void openForm(groupId, debt)} />
      {Form && (
        <Form open={isFormOpen} onOpenChange={setIsFormOpen} initialGroupId={settled?.groupId} initialDebt={settled?.debt} />
      )}
    </>
  );
};

export default SplitsWidget;
