import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  InvitationList,
  InvitationRow,
  LoadingFallback,
  Sheet,
  SheetTrigger,
  SidePanel,
} from "@flaner/ui-components";
import { Inbox, Send } from "lucide-react";
import { useState } from "react";
import {
  useAcceptFriendRequestMutation,
  useCancelFriendRequestMutation,
  useGetReceivedFriendRequestRealtimeQuery,
  useGetSentFriendRequestRealtimeQuery,
  useRejectFriendRequestMutation,
} from "../../hooks";
import { useCommunityTranslations } from "../../hooks/useCommunityTranslations";
import { useSheet } from "@flaner/shared/hooks";

export function InvitationsSheet() {
  const { t, i18n } = useCommunityTranslations();
  const [open, { setOpen }] = useSheet({ hashTarget: "#friend-requests" });

  // Queries
  const { data: receivedRequests = [], isLoading: loadingReceived } = useGetReceivedFriendRequestRealtimeQuery();
  const { data: sentRequests = [], isLoading: loadingSent } = useGetSentFriendRequestRealtimeQuery();

  // Mutations
  const acceptRequest = useAcceptFriendRequestMutation();
  const rejectRequest = useRejectFriendRequestMutation();
  const cancelRequest = useCancelFriendRequestMutation();

  const pendingCount = receivedRequests.length;
  const formatDate = (timestamp: number) => new Date(timestamp).toLocaleDateString(i18n.language);

  const [acceptingAll, setAcceptingAll] = useState(false);
  const acceptAll = async () => {
    setAcceptingAll(true);
    for (const req of receivedRequests) {
      // A failure shows its toast and stays on the list; the others are still accepted
      await acceptRequest
        .mutateAsync({ uid: req.senderUid, username: req.senderUsername, avatarUrl: req.senderAvatarUrl })
        .catch(() => undefined);
    }
    setAcceptingAll(false);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          className="relative size-10 sm:h-10 sm:w-auto px-0 sm:px-4 gap-2 font-medium border-border hover:bg-accent/50 rounded-xl transition-all flex items-center justify-center shrink-0"
          title={t("invitations.button")}
          aria-label={t("invitations.button")}
        >
          <Inbox className="size-4 shrink-0" />
          <span className="hidden sm:inline">{t("invitations.button")}</span>
          {pendingCount > 0 && (
            <Badge
              shape="count"
              size="sm"
              variant="solid-danger"
              className="absolute -top-1 -right-1 ring-2 ring-background animate-pulse"
            >
              {pendingCount > 99 ? "99+" : pendingCount}
            </Badge>
          )}
        </Button>
      </SheetTrigger>

      <SidePanel title={t("invitations.title")} description={t("invitations.desc")}>
        {loadingReceived ? (
          <LoadingFallback text={false} />
        ) : (
          <InvitationList
            label={t("invitations.receivedCount", { count: receivedRequests.length })}
            count={receivedRequests.length}
            empty={<EmptyState variant="card" size="sm" icon={<Inbox />} title={t("invitations.emptyReceived")} />}
            acceptAll={{
              onConfirm: () => void acceptAll(),
              isBusy: acceptingAll,
              title: t("invitations.acceptAllTitle", { count: receivedRequests.length }),
              description: t("invitations.acceptAllDesc"),
              confirmLabel: t("invitations.acceptAllConfirm"),
            }}
          >
            {receivedRequests.map((req) => {
              const sender = { uid: req.senderUid, username: req.senderUsername, avatarUrl: req.senderAvatarUrl };
              const isAccepting = acceptRequest.isPending && acceptRequest.variables?.uid === req.senderUid;
              const isRejecting = rejectRequest.isPending && rejectRequest.variables?.uid === req.senderUid;
              return (
                <InvitationRow
                  key={req.id}
                  kind="respond"
                  name={req.senderUsername}
                  meta={formatDate(req.createdAt)}
                  leading={<Avatar name={req.senderUsername} src={req.senderAvatarUrl} />}
                  busy={isAccepting ? "accept" : isRejecting ? "decline" : undefined}
                  disabled={acceptingAll}
                  onAccept={() => acceptRequest.mutate(sender)}
                  onDecline={() => rejectRequest.mutate(sender)}
                />
              );
            })}
          </InvitationList>
        )}

        {loadingSent ? (
          <LoadingFallback text={false} />
        ) : (
          <InvitationList
            label={t("invitations.sentCount", { count: sentRequests.length })}
            count={sentRequests.length}
            empty={<EmptyState variant="card" size="sm" icon={<Send />} title={t("invitations.emptySent")} />}
          >
            {sentRequests.map((req) => (
              <InvitationRow
                key={req.id}
                kind="sent"
                name={req.receiverUsername}
                meta={t("invitations.sentOn", { date: formatDate(req.createdAt) })}
                leading={<Avatar name={req.receiverUsername} src={req.receiverAvatarUrl} />}
                busy={cancelRequest.isPending && cancelRequest.variables === req.receiverUid ? "decline" : undefined}
                onDecline={() => cancelRequest.mutate(req.receiverUid)}
              />
            ))}
          </InvitationList>
        )}
      </SidePanel>
    </Sheet>
  );
}

export default InvitationsSheet;
