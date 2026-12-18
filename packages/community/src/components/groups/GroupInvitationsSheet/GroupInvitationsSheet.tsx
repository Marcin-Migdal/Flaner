import { Avatar, Badge, Button, InvitationList, InvitationRow, LoadingFallback, Sheet, SheetTrigger, SidePanel } from "@flaner/ui-components";
import { Mail } from "lucide-react";
import { useAuth } from "@flaner/shared/context";
import { useCommunityTranslations } from "../../../hooks/useCommunityTranslations";
import { useSheet } from "@flaner/shared/hooks";
import { useState } from "react";
import { useAcceptGroupInvitationMutation, useGetUserGroupInvitationsQuery, useGetUsersQuery, useRejectGroupInvitationMutation } from "../../../hooks";

export function GroupInvitationsSheet() {
  const { t, i18n } = useCommunityTranslations();
  const { user } = useAuth();
  const [open, { setOpen }] = useSheet({ hashTarget: "#group-invitations" });
  const [processingId, setProcessingId] = useState<string | null>(null);

  const { data: invitations = [], isLoading } = useGetUserGroupInvitationsQuery(user?.uid);
  const acceptMutation = useAcceptGroupInvitationMutation();
  const rejectMutation = useRejectGroupInvitationMutation();

  // We need to fetch profiles of the invitors
  const invitorIds = [...new Set(invitations.map(i => i.invitedByUserId))];
  const { data: invitorProfiles } = useGetUsersQuery(invitorIds.length > 0 ? invitorIds : []);

  if (invitations.length === 0) {
    return null;
  }

  const handleAccept = async (groupId: string) => {
    if (!user || processingId) return;
    setProcessingId(`accept-${groupId}`);
    try {
      await acceptMutation.mutateAsync({ groupId, userId: user.uid });
      if (invitations.length === 1) setOpen(false); // Close if it was the last one
    } catch {
      // Handled globally
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (groupId: string) => {
    if (!user || processingId) return;
    setProcessingId(`reject-${groupId}`);
    try {
      await rejectMutation.mutateAsync({ groupId, userId: user.uid });
      if (invitations.length === 1) setOpen(false); // Close if it was the last one
    } catch {
      // Handled globally
    } finally {
      setProcessingId(null);
    }
  };

  const acceptAll = async () => {
    if (!user || processingId) return;
    setProcessingId("all");
    for (const inv of invitations) {
      // A failure shows its toast and stays on the list; the others are still accepted
      await acceptMutation.mutateAsync({ groupId: inv.groupId, userId: user.uid }).catch(() => undefined);
    }
    setProcessingId(null);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="secondary"
          size="icon"
          className="relative size-12 shrink-0 rounded-2xl"
          aria-label={t("groupInvitations.title")}
        >
          <Mail className="size-5" />
          {invitations.length > 0 && (
            <Badge
              shape="count"
              size="sm"
              variant="solid-danger"
              className="absolute -top-1 -right-1 ring-2 ring-background animate-pulse"
            >
              {invitations.length > 99 ? "99+" : invitations.length}
            </Badge>
          )}
        </Button>
      </SheetTrigger>
      <SidePanel title={t("groupInvitations.title")} description={t("groupInvitations.desc")}>
        {isLoading ? (
          <LoadingFallback text={false} />
        ) : (
          <InvitationList
            label={t("groupInvitations.receivedCount", { count: invitations.length })}
            count={invitations.length}
            acceptAll={{
              onConfirm: () => void acceptAll(),
              isBusy: processingId === "all",
              title: t("groupInvitations.acceptAllTitle", { count: invitations.length }),
              description: t("groupInvitations.acceptAllDesc"),
              confirmLabel: t("groupInvitations.acceptAllConfirm"),
            }}
          >
            {invitations.map((inv) => {
              const invitor = invitorProfiles?.find((p) => p.uid === inv.invitedByUserId);
              const invitorName = invitor?.username || t("groupInvitations.someone");
              const busy =
                processingId === `accept-${inv.groupId}` ? "accept" : processingId === `reject-${inv.groupId}` ? "decline" : undefined;
              return (
                <InvitationRow
                  key={inv.groupId}
                  kind="respond"
                  name={inv.groupName}
                  meta={t("groupInvitations.meta", {
                    name: invitorName,
                    date: new Date(inv.invitedAt).toLocaleDateString(i18n.language),
                  })}
                  leading={<Avatar name={inv.groupName} src={inv.groupAvatarUrl} className="rounded-xl" fallbackClassName="rounded-xl" />}
                  busy={busy}
                  disabled={!!processingId && !busy}
                  onAccept={() => void handleAccept(inv.groupId)}
                  onDecline={() => void handleReject(inv.groupId)}
                />
              );
            })}
          </InvitationList>
        )}
      </SidePanel>
    </Sheet>
  );
}
