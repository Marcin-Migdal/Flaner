import { MFE_NAMES } from "@flaner/shared/constants";
import { useAuth } from "@flaner/shared/context";
import { useMoneyFormatter, useToday } from "@flaner/shared/hooks";
import type { WaitingItem, WaitingItemsProps } from "@flaner/shared/types";
import { keepPreviousData } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { CalendarCheck, PiggyBank, Vote } from "lucide-react";
import { useEffect, useMemo } from "react";
import { confirmSettlement, deleteSettlement } from "../../api/splits";
import {
  useGetEventParticipantsProfilesQuery,
  useGetReceivedBudgetInvitationsRealtimeQuery,
  useGetSettlementsToConfirmRealtimeQuery,
  useGetUserSchedulerEventsRealtimeQuery,
  useGetUserSplitGroupsRealtimeQuery,
} from "../../hooks/api/query";
import { eventLink } from "../CalendarWidget/eventLink";
import { useEventTexts } from "../CalendarWidget/useEventTexts";
import { getWaitingEvents, type WaitingEvent } from "./getWaitingEvents";

const OPTIONS = { meta: { widget: { id: "waiting", remote: MFE_NAMES.PLANNING } } };
const BASE = `/${MFE_NAMES.PLANNING}`;

/**
 * Planning's part of "Waiting for you" on Start (loaded by core through the `./WaitingItems` expose): events to vote on
 * or to choose a date of, settlements to confirm and account invitations.
 */
export const WaitingItems = ({ onItemsChange }: WaitingItemsProps) => {
  const { user } = useAuth();
  const uid = user?.uid ?? "";
  const today = useToday();
  const { t, locale } = useEventTexts(today);
  const { format: formatMoney } = useMoneyFormatter();
  const events = useGetUserSchedulerEventsRealtimeQuery(OPTIONS);
  const settlements = useGetSettlementsToConfirmRealtimeQuery(OPTIONS);
  const invitations = useGetReceivedBudgetInvitationsRealtimeQuery(OPTIONS);
  // Only for their names
  const hasSettlements = !!settlements.data?.length;
  const splitGroups = useGetUserSplitGroupsRealtimeQuery({ ...OPTIONS, enabled: !!user && hasSettlements });

  const people = new Set([
    ...(settlements.data ?? []).map(({ payerId }) => payerId),
    ...(invitations.data ?? []).map(({ inviterId }) => inviterId),
  ]);
  const uids = [...people].sort();
  const { data: profiles, isFetching } = useGetEventParticipantsProfilesQuery(uids, { ...OPTIONS, placeholderData: keepPreviousData });
  // An answered person needs no new names, so their row goes at once
  const isMissingNames =
    (isFetching && uids.some((id) => !profiles?.some((profile) => profile.id === id))) ||
    (hasSettlements && !splitGroups.data && !splitGroups.error);

  const items = useMemo((): WaitingItem[] | undefined => {
    if (!events.data || !settlements.data || !invitations.data) return undefined;
    const profileOf = (id: string) => profiles?.find((profile) => profile.id === id);
    const nameOf = (id: string) => profileOf(id)?.name || t("splits.unknownUser");
    const describe = ({ reason, deadlineDay }: WaitingEvent) => {
      if (reason !== "open") return t(`waitingItems.${reason}`);
      return deadlineDay ? t("waitingItems.votingUntil", { date: format(parseISO(deadlineDay), "d MMM", { locale }) }) : t("waitingItems.votingOpen");
    };

    return [
      ...getWaitingEvents(events.data, uid, today).map(
        (event): WaitingItem => ({
          id: `event_${event.id}`,
          kind: "event",
          leading: { Icon: event.need === "vote" ? Vote : CalendarCheck },
          title: event.name,
          description: describe(event),
          date: event.date,
          deadline: event.deadline,
          to: eventLink(event.id),
          action: { type: "open", label: t(`waitingItems.${event.need}`) },
        }),
      ),
      ...settlements.data.flatMap(({ id, groupId, payerId, amount, currency, createdAt }): WaitingItem[] => {
        const group = splitGroups.data?.find((splitGroup) => splitGroup.id === groupId);
        // The user has left it, or it is being deleted: it cannot be answered any more
        if (!group) return [];
        return [
          {
            id: `settlement_${id}`,
            kind: "settlement",
            leading: { avatar: { name: nameOf(payerId), url: profileOf(payerId)?.avatarUrl } },
            title: t("waitingItems.paysBack", { name: nameOf(payerId) }),
            amount: formatMoney(amount, currency),
            description: group.name,
            date: createdAt,
            to: { pathname: `${BASE}/splits`, hash: groupId },
            action: {
              type: "answer",
              accept: async (me) => {
                await confirmSettlement(groupId, id, me.uid);
              },
              decline: (me) => deleteSettlement(groupId, id, me.uid),
            },
          },
        ];
      }),
      ...invitations.data.map(
        ({ accountId, inviterId, createdAt }): WaitingItem => ({
          id: `budget_invitation_${accountId}`,
          kind: "invitation",
          leading: { Icon: PiggyBank },
          // The account's own name is encrypted
          title: t("waitingItems.budgetAccount"),
          description: t("waitingItems.budgetInvitation", { name: nameOf(inviterId) }),
          date: createdAt,
          to: { pathname: `${BASE}/budget/settings`, search: `?invitation=${accountId}` },
          action: { type: "open", label: t("waitingItems.check") },
        }),
      ),
    ];
  }, [events.data, settlements.data, invitations.data, splitGroups.data, profiles, uid, today, t, locale, formatMoney]);

  useEffect(() => {
    // What was reported before stays until the names of the new people and split groups are here
    if (!isMissingNames) onItemsChange?.(items);
  }, [items, isMissingNames, onItemsChange]);

  const needed = hasSettlements ? [events, settlements, invitations, splitGroups] : [events, settlements, invitations];
  const failed = needed.find(({ data, error }) => !data && error);
  if (failed) throw failed.error;

  return null;
};

export default WaitingItems;
