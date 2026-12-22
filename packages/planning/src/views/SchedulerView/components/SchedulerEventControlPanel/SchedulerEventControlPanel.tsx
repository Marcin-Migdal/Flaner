import { useAuth } from "@flaner/shared/context";
import { ConfirmationPopup } from "@flaner/ui-components";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import type { SchedulerEvent } from "../../../../api/events/types";
import type { ParticipantResult } from "../../../../api/participants";
import { EventModal } from "../../../../components/EventModal";
import { FinalizeEventModal } from "../../../../components/FinalizeEventModal";
import {
  useBatchVoteUnvotedSlotsMutation,
  useDeleteEventMutation,
  useLeaveEventMutation,
  useUnfinalizeEventMutation,
} from "../../../../hooks/api/mutation";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { SchedulerEventHeader } from "./components/SchedulerEventHeader";
import { SchedulerPeoplePanel } from "./components/SchedulerPeoplePanel";

export type SchedulerEventControlPanelProps = {
  events?: SchedulerEvent[];
  isEventsLoading: boolean;
  activeEvent: SchedulerEvent | null;
  participants?: ParticipantResult[];
};

export const SchedulerEventControlPanel = ({
  events,
  isEventsLoading,
  activeEvent,
  participants = [],
}: SchedulerEventControlPanelProps) => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  const navigate = useNavigate();

  const { mutateAsync: deleteEvent, isPending: isDeletingEvent } = useDeleteEventMutation();
  const { mutateAsync: leaveEvent, isPending: isLeavingEvent } = useLeaveEventMutation();
  const { mutateAsync: unfinalizeEvent, isPending: isUnfinalizingEvent } = useUnfinalizeEventMutation();
  const { mutateAsync: batchVoteUnvoted, isPending: isBatchVoting } = useBatchVoteUnvotedSlotsMutation();

  const [eventToEdit, setEventToEdit] = useState<SchedulerEvent | null>(null);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [eventToDelete, setEventToDelete] = useState<{ id: string; name: string } | null>(null);
  const [eventIdToLeave, setEventIdToLeave] = useState<string | null>(null);
  const [isReopenConfirmOpen, setIsReopenConfirmOpen] = useState(false);
  const [isFinalizeModalOpen, setIsFinalizeModalOpen] = useState(false);
  const [isRejectConfirmOpen, setIsRejectConfirmOpen] = useState(false);
  const [isPeopleOpen, setIsPeopleOpen] = useState(false);

  const isOwner = !activeEvent?.creatorId || activeEvent.creatorId === user?.uid;

  const unvotedCount = useMemo(() => {
    if (!activeEvent || !user?.uid || activeEvent.isFinalized) return 0;
    return activeEvent.proposedDates.filter(
      (slot) => !slot.votes || slot.votes[user.uid] === undefined,
    ).length;
  }, [activeEvent, user]);

  const notVotingCount = useMemo(() => {
    if (!activeEvent || activeEvent.isFinalized) return 0;
    return activeEvent.participants.filter((uid) => !activeEvent.proposedDates.some((slot) => slot.votes?.[uid])).length;
  }, [activeEvent]);

  const handleRejectUnvoted = async () => {
    if (!activeEvent || !user?.uid) return;
    await batchVoteUnvoted(
      {
        eventId: activeEvent.id,
        userId: user.uid,
        fallbackVote: "no",
      },
      {
        onSuccess: () => {
          setIsRejectConfirmOpen(false);
        },
      },
    );
  };

  const handleEditEvent = (event: SchedulerEvent) => {
    setEventToEdit(event);
    setIsEventModalOpen(true);
  };

  const handleCreateEvent = () => {
    setEventToEdit(null);
    setIsEventModalOpen(true);
  };

  const handleSelectEvent = (eventId: string) => {
    navigate({ hash: eventId });
  };

  /** The event is gone from the user's list: show another one, or the empty state */
  const showNextEvent = (goneEventId: string) => {
    if (activeEvent?.id !== goneEventId) return;
    const next = events?.find((ev) => ev.id !== goneEventId);
    navigate({ hash: next?.id ?? "" }, { replace: true });
  };

  const handleConfirmDelete = async () => {
    if (!eventToDelete) return;
    const eventId = eventToDelete.id;
    await deleteEvent(eventId, {
      onSuccess: () => {
        setEventToDelete(null);
        showNextEvent(eventId);
      },
    });
  };

  const handleConfirmLeave = async () => {
    if (!eventIdToLeave) return;
    await leaveEvent(eventIdToLeave, {
      onSuccess: () => {
        setEventIdToLeave(null);
        showNextEvent(eventIdToLeave);
      },
    });
  };

  const handleConfirmReopen = async () => {
    if (!activeEvent) return;
    await unfinalizeEvent(
      { event: activeEvent },
      {
        onSuccess: () => {
          setIsReopenConfirmOpen(false);
        },
      },
    );
  };

  return (
    <div>
      <SchedulerEventHeader
        events={events}
        isEventsLoading={isEventsLoading}
        activeEvent={activeEvent}
        participants={participants}
        isOwner={isOwner}
        unvotedCount={unvotedCount}
        notVotingCount={notVotingCount}
        onRejectUnvoted={() => setIsRejectConfirmOpen(true)}
        onSelectEvent={handleSelectEvent}
        onEditEvent={handleEditEvent}
        onDeleteEvent={setEventToDelete}
        onLeaveEvent={setEventIdToLeave}
        onCreateEventClick={handleCreateEvent}
        onFinalizeClick={() => setIsFinalizeModalOpen(true)}
        onReopenClick={() => setIsReopenConfirmOpen(true)}
        onOpenPeople={() => setIsPeopleOpen(true)}
      />

      {activeEvent && (
        <SchedulerPeoplePanel
          open={isPeopleOpen}
          onOpenChange={setIsPeopleOpen}
          event={activeEvent}
          participants={participants}
          currentUserId={user?.uid}
          isOwner={isOwner}
        />
      )}

      <EventModal
        eventToEdit={eventToEdit}
        isOpen={isEventModalOpen}
        onOpenChange={(open) => {
          setIsEventModalOpen(open);
          if (!open) setEventToEdit(null);
        }}
        onSuccess={(event) => {
          if (event?.id) {
            navigate({ hash: event.id });
          }
        }}
      />

      {/* Finalize Event Modal for Creator */}
      {activeEvent && (
        <FinalizeEventModal
          open={isFinalizeModalOpen}
          onOpenChange={setIsFinalizeModalOpen}
          event={activeEvent}
          participantsProfiles={participants}
          currentUserId={user?.uid}
        />
      )}

      <ConfirmationPopup
        open={!!eventToDelete}
        onOpenChange={(open) => {
          if (!open) setEventToDelete(null);
        }}
        title={t("deleteModal.title")}
        description={t("deleteModal.description", { name: eventToDelete?.name })}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleConfirmDelete}
        isConfirming={isDeletingEvent}
        variant="destructive"
      />

      <ConfirmationPopup
        open={!!eventIdToLeave}
        onOpenChange={(open) => {
          if (!open) setEventIdToLeave(null);
        }}
        title={t("leaveConfirm.title")}
        confirmLabel={t("leaveConfirm.confirm")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleConfirmLeave}
        isConfirming={isLeavingEvent}
        variant="destructive"
      />

      <ConfirmationPopup
        open={isReopenConfirmOpen}
        onOpenChange={setIsReopenConfirmOpen}
        title={t("reopenConfirm.title")}
        description={t("reopenConfirm.description")}
        confirmLabel={t("actions.reopenVoting")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleConfirmReopen}
        isConfirming={isUnfinalizingEvent}
        variant="brand"
      />

      <ConfirmationPopup
        open={isRejectConfirmOpen}
        onOpenChange={setIsRejectConfirmOpen}
        title={t("rejectConfirm.title")}
        confirmLabel={t("rejectConfirm.confirm")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleRejectUnvoted}
        isConfirming={isBatchVoting}
        variant="destructive"
      />
    </div>
  );
};
