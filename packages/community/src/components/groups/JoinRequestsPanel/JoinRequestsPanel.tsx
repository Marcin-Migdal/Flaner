import { useIsMobile } from "@flaner/shared/hooks";
import { Avatar, Badge, Button, EmptyState, InvitationList, InvitationRow } from "@flaner/ui-components";
import { Inbox } from "lucide-react";
import { useState } from "react";
import {
  useAcceptJoinRequestMutation,
  useGetGroupRequestsQuery,
  useGetUsersQuery,
  useRejectJoinRequestMutation,
} from "../../../hooks";
import { useCommunityTranslations } from "../../../hooks/useCommunityTranslations";
import { joinRequestsPanelStyles as styles } from "./JoinRequestsPanel.styles";

/** Requests shown on a phone before "Show all" */
export const PHONE_VISIBLE_REQUESTS = 3;
/** The `desktop` breakpoint (theme.css): from there the panel is a column next to the people */
const DESKTOP_BREAKPOINT = 1080;
const DAY = 24 * 60 * 60 * 1000;

/** "today" / "yesterday" for the last two days, the date before that. */
const formatRequestDate = (timestamp: number, language: string) => {
  const startOfToday = new Date().setHours(0, 0, 0, 0);
  const daysAgo = Math.ceil((startOfToday - timestamp) / DAY);
  if (daysAgo <= 1) return new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(-daysAgo, "day");
  return new Date(timestamp).toLocaleDateString(language);
};

type JoinRequestsPanelProps = {
  groupId: string;
};

/** "Join requests" of a group: the shared invitation list, next to the people on desktop and above them on a phone. */
export function JoinRequestsPanel({ groupId }: JoinRequestsPanelProps) {
  const { t, i18n } = useCommunityTranslations();
  const isPhone = useIsMobile(DESKTOP_BREAKPOINT);
  const [showAll, setShowAll] = useState(false);
  const [acceptingAll, setAcceptingAll] = useState(false);

  const { data: unordered = [] } = useGetGroupRequestsQuery(groupId);
  // Newest first
  const requests = [...unordered].sort((a, b) => b.requestedAt - a.requestedAt);
  const { data: profiles } = useGetUsersQuery(requests.map((r) => r.userId));
  const acceptMutation = useAcceptJoinRequestMutation();
  const rejectMutation = useRejectJoinRequestMutation();

  const isBusy = acceptingAll || acceptMutation.isPending || rejectMutation.isPending;
  const shown = isPhone && !showAll ? requests.slice(0, PHONE_VISIBLE_REQUESTS) : requests;

  const acceptAll = async () => {
    setAcceptingAll(true);
    for (const request of requests) {
      // A failure shows its toast and stays on the list; the others are still accepted
      await acceptMutation.mutateAsync({ groupId, userId: request.userId }).catch(() => undefined);
    }
    setAcceptingAll(false);
  };

  return (
    <section className={styles.root} aria-labelledby="group-requests-title">
      <div className={styles.header}>
        <h2 id="group-requests-title" className={styles.title}>
          {t("joinRequests.title")}
        </h2>
        {requests.length > 0 && (
          <Badge shape="count" variant="solid-danger" aria-label={t("joinRequests.countLabel", { count: requests.length })}>
            {requests.length > 99 ? "99+" : requests.length}
          </Badge>
        )}
      </div>

      <InvitationList
        className={styles.list}
        label={t("joinRequests.waiting", { count: requests.length })}
        count={requests.length}
        empty={
          <EmptyState
            className={styles.empty}
            icon={<Inbox />}
            title={t("joinRequests.emptyTitle")}
            description={t("joinRequests.emptyDesc")}
          />
        }
        acceptAll={{
          onConfirm: () => void acceptAll(),
          isBusy: acceptingAll,
          title: t("joinRequests.acceptAllTitle", { count: requests.length }),
          description: t("joinRequests.acceptAllDesc"),
          confirmLabel: t("joinRequests.acceptAllConfirm"),
        }}
      >
        {shown.map((request) => {
          const name = profiles?.find((p) => p.uid === request.userId)?.username || request.userId;
          const avatarUrl = profiles?.find((p) => p.uid === request.userId)?.avatarUrl;
          const busy =
            acceptMutation.isPending && acceptMutation.variables?.userId === request.userId
              ? "accept"
              : rejectMutation.isPending && rejectMutation.variables?.userId === request.userId
                ? "decline"
                : undefined;

          return (
            <InvitationRow
              key={request.userId}
              kind="respond"
              name={name}
              meta={formatRequestDate(request.requestedAt, i18n.language)}
              leading={<Avatar name={name} src={avatarUrl} />}
              busy={busy}
              disabled={isBusy && !busy}
              onAccept={() => acceptMutation.mutate({ groupId, userId: request.userId })}
              onDecline={() => rejectMutation.mutate({ groupId, userId: request.userId })}
            />
          );
        })}
        {shown.length < requests.length && (
          <li>
            <Button variant="ghost" className={styles.showAll} onClick={() => setShowAll(true)}>
              {t("joinRequests.showAll", { count: requests.length })}
            </Button>
          </li>
        )}
      </InvitationList>
    </section>
  );
}
