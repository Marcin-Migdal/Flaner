import { useIsMobile } from "@flaner/shared/hooks";
import { Button, ConfirmationPopup, Sheet, SidePanel } from "@flaner/ui-components";
import { ArrowLeft, UserPlus } from "lucide-react";
import { useState } from "react";
import type { SchedulerEvent } from "../../../../../../api/events/types";
import type { ParticipantResult } from "../../../../../../api/participants";
import { useUpdateEventMutation } from "../../../../../../hooks/api/mutation";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import { SchedulerAddPeople } from "../SchedulerAddPeople";
import { SchedulerPeopleList } from "../SchedulerPeopleList";
import { schedulerPeoplePanelStyles as styles } from "./SchedulerPeoplePanel.styles";

export type SchedulerPeoplePanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: SchedulerEvent;
  participants: ParticipantResult[];
  currentUserId?: string;
  isOwner: boolean;
};

/**
 * "People and votes": who is in the event and how each voted. The organiser of an open event adds people (a step in
 * the same panel) and removes them; a participant only reads it, and a confirmed event's list cannot change.
 */
export const SchedulerPeoplePanel = ({ open, onOpenChange, event, participants, currentUserId, isOwner }: SchedulerPeoplePanelProps) => {
  const { t } = usePlanningTranslations();
  const isMobile = useIsMobile();
  const [step, setStep] = useState<"list" | "add">("list");
  const [toRemove, setToRemove] = useState<{ id: string; name: string } | null>(null);
  const { mutateAsync: updateEvent, isPending: isRemoving } = useUpdateEventMutation();
  // Adding is saved click by click: no "updated" toast each time, only a failure
  const { mutateAsync: saveAdded } = useUpdateEventMutation({
    meta: { errorMessageKey: "planning:toasts.events.updateError" },
  });

  const canEdit = isOwner && !event.isFinalized;
  const isAdding = canEdit && step === "add";

  const handleOpenChange = (next: boolean) => {
    if (!next) setStep("list");
    onOpenChange(next);
  };

  const handleRemove = async () => {
    if (!toRemove) return;
    try {
      await updateEvent(
        { eventId: event.id, data: { participants: event.participants.filter((uid) => uid !== toRemove.id) } },
        { onSuccess: () => setToRemove(null) },
      );
    } catch {
      // The failure is toasted by the mutation; the confirmation stays open for another try
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SidePanel
          side={isMobile ? "bottom" : "right"}
          className={styles.content}
          title={
            isAdding ? (
              <span className={styles.title}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-lg"
                  className={styles.back}
                  aria-label={t("scheduler.add.back")}
                  onClick={() => setStep("list")}
                >
                  <ArrowLeft />
                </Button>
                {t("scheduler.add.title")}
              </span>
            ) : (
              t("scheduler.panel.title")
            )
          }
          description={event.name}
        >
          {isAdding ? (
            <SchedulerAddPeople
              participants={event.participants}
              currentUserId={currentUserId}
              onChangeParticipants={async (next) => {
                await saveAdded({ eventId: event.id, data: { participants: next } });
              }}
              onDone={() => setStep("list")}
            />
          ) : (
            <div className={styles.body}>
              {canEdit && (
                <Button type="button" size="xl" className={styles.addPeople} onClick={() => setStep("add")}>
                  <UserPlus aria-hidden="true" />
                  {t("scheduler.panel.addPeople")}
                </Button>
              )}
              <SchedulerPeopleList
                event={event}
                participants={participants}
                currentUserId={currentUserId}
                canRemove={canEdit}
                onRemove={setToRemove}
              />
            </div>
          )}
        </SidePanel>
      </Sheet>

      <ConfirmationPopup
        open={toRemove !== null}
        onOpenChange={(next) => {
          if (!next) setToRemove(null);
        }}
        title={t("scheduler.panel.removeConfirm.title")}
        description={t("scheduler.panel.removeConfirm.description", { name: toRemove?.name })}
        confirmLabel={t("scheduler.panel.removeConfirm.confirm")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleRemove}
        isConfirming={isRemoving}
        variant="destructive"
      />
    </>
  );
};
