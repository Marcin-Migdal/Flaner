import { BigCalendar, Button } from "@flaner/ui-components";
import { parseISO } from "date-fns";
import { ListSortDescending } from "lucide-react";
import { useEffect, useState } from "react";
import { useIsMobile } from "@flaner/shared/hooks";
import { getSlotKey, type SchedulerEvent, type VoteType } from "../../../../../../api/events/types";
import type { ParticipantResult } from "../../../../../../api/participants";
import { AvailabilityGridView } from "../../../../../../components/AvailabilityGridView";
import { SlotEventComponent } from "../../../../../../components/SlotEventComponent";
import { SlotMoreEventsPopover } from "../../../../../../components/SlotMoreEventsPopover";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import { getSlotColorValue } from "../../../../../../utils/slotColors";
import { SchedulerViewSwitch, type SchedulerCalendarView } from "../SchedulerViewSwitch";

export type SchedulerBigCalendarProps = {
  activeEvent: SchedulerEvent;
  participants: ParticipantResult[];
  currentUserId?: string;
  topVotedSlotIndices: Set<number>;
  currentCalendarView: SchedulerCalendarView;
  onViewChange: (view: SchedulerCalendarView) => void;
  onVoteSlot: (slotIndex: number, newVote: VoteType | null) => Promise<void>;
  onSlotClick: (slotIndex: number) => void;
  onOpenRankedSheet: () => void;
};

const MD_TABLET_HEIGHT = 1200;

export const SchedulerBigCalendar = ({
  activeEvent,
  participants,
  currentUserId,
  topVotedSlotIndices,
  currentCalendarView,
  onViewChange,
  onVoteSlot,
  onSlotClick,
  onOpenRankedSheet,
}: SchedulerBigCalendarProps) => {
  const { t } = usePlanningTranslations();
  const isMobile = useIsMobile();

  const [isTabletHeight, setIsTabletHeight] = useState<boolean>(() => {
    return typeof window !== "undefined" ? window.innerHeight <= MD_TABLET_HEIGHT : true;
  });

  useEffect(() => {
    const mql = window.matchMedia(`(max-height: ${MD_TABLET_HEIGHT}px)`);
    const onChange = () => setIsTabletHeight(window.innerHeight <= MD_TABLET_HEIGHT);

    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  const maxEventsPerDay = isMobile ? 2 : isTabletHeight ? 3 : 4;

  const toolbar = (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-8 sm:size-9"
        onClick={onOpenRankedSheet}
        title={t("ranking.title")}
        aria-label={t("ranking.title")}
      >
        <ListSortDescending className="size-4" />
      </Button>
      <SchedulerViewSwitch view={currentCalendarView} onViewChange={onViewChange} />
    </>
  );

  // Availability has no months to page through, so it is not a calendar view: its own header, the same switch
  if (currentCalendarView === "grid") {
    return (
      <AvailabilityGridView
        event={activeEvent}
        participantsProfiles={participants}
        currentUserId={currentUserId}
        onVoteSlot={onVoteSlot}
        toolbar={toolbar}
      />
    );
  }

  return (
    <BigCalendar
      fitContainer
      view="month"
      views={["month"]}
      slotSize="lg"
      headerRightContent={toolbar}
      events={activeEvent.proposedDates.map((d, index) => ({
        id: index.toString(),
        title: activeEvent.name,
        start: parseISO(d.start),
        end: parseISO(d.end),
        color: getSlotColorValue(d.color),
        metaData: {
          slotIndex: index,
          votes: d.votes || {},
          totalParticipantsCount: activeEvent.participants.length,
          participantsProfiles: participants,
          currentUserId,
          isTopVoted: topVotedSlotIndices.has(index),
          isFinalized: activeEvent.isFinalized,
          isWinningSlot: activeEvent.isFinalized && activeEvent.finalizedSlotKey === getSlotKey(d),
          onQuickVote: async (newVote: VoteType | null) => {
            await onVoteSlot(index, newVote);
          },
        },
      }))}
      renderEvent={SlotEventComponent}
      maxEventsPerDay={maxEventsPerDay}
      renderMoreEvents={(hiddenEvents, day) => (
        <SlotMoreEventsPopover
          events={hiddenEvents}
          day={day}
          onSlotClick={(calEv) => {
            onSlotClick(parseInt(String(calEv.id), 10));
          }}
        />
      )}
      onEventClick={(calEv) => {
        onSlotClick(parseInt(String(calEv.id), 10));
      }}
    />
  );
};

export default SchedulerBigCalendar;
