import { MFE_NAMES } from "@flaner/shared/constants";
import { useAuth } from "@flaner/shared/context";
import { useToday } from "@flaner/shared/hooks";
import type { WidgetProps } from "@flaner/shared/types";
import { toast } from "@flaner/shared/utils";
import { Button, EmptyState } from "@flaner/ui-components";
import { CalendarPlus2, CalendarX2 } from "lucide-react";
import { useState, type ComponentType } from "react";
import { useGetUserSchedulerEventsRealtimeQuery } from "../../hooks/api/query/useGetUserSchedulerEventsRealtimeQuery";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import type { EventModalProps } from "../EventModal";
import { EventList } from "./components/EventList";
import { LargeCalendar } from "./components/LargeCalendar";
import { getLargeLayout } from "./getLargeLayout";
import { getUpcomingEvents } from "./getUpcomingEvents";
import { getVotingEvents } from "./getVotingEvents";
import { useEventTexts } from "./useEventTexts";

const QUERY_META = { widget: { id: "calendar", remote: MFE_NAMES.PLANNING } };

type CalendarContentProps = WidgetProps & { isAdding: boolean; onAddEvent: () => void };

const CalendarContent = ({
  size = "medium",
  contentHeight = 0,
  skeleton = null,
  isOffline = false,
  onHeaderChange,
  isAdding,
  onAddEvent,
}: CalendarContentProps) => {
  const { user } = useAuth();
  const today = useToday();
  const texts = useEventTexts(today);
  const { data, error } = useGetUserSchedulerEventsRealtimeQuery({ meta: QUERY_META });

  if (!data && error) throw error;
  // Offline, no events at all may only mean that none are saved on this device
  if (!data || (isOffline && data.length === 0)) return skeleton;

  if (data.length === 0) {
    const add = (
      <Button variant="outline" disabled={isAdding} onClick={onAddEvent}>
        {texts.t("calendarWidget.addEvent")}
      </Button>
    );
    return (
      <EmptyState size="compact" icon={<CalendarPlus2 aria-hidden="true" />} title={texts.t("calendarWidget.neverUsed")} action={add} />
    );
  }

  const events = getUpcomingEvents(data, today);
  const votings = getVotingEvents(data, user?.uid ?? "", today);
  const isLarge = size === "large";
  // Without a dated event the large widget still lists the votes, when at least one row fits
  const hasContent =
    events.length > 0 ||
    (isLarge && getLargeLayout({ contentHeight, isWide: false, eventCount: 0, votingCount: votings.length }).votings > 0);

  if (!hasContent) {
    const title =
      votings.length > 0
        ? texts.t("calendarWidget.noneWithDateVoting", { count: votings.length })
        : texts.t("calendarWidget.noneWithDate");
    return <EmptyState size="compact" icon={<CalendarX2 aria-hidden="true" />} title={title} />;
  }

  return isLarge ? (
    <LargeCalendar
      events={events}
      votings={votings}
      texts={texts}
      today={today}
      contentHeight={contentHeight}
      onHeaderChange={onHeaderChange}
    />
  ) : (
    <EventList
      events={events}
      texts={texts}
      isSmall={size === "small"}
      contentHeight={contentHeight}
      onHeaderChange={onHeaderChange}
    />
  );
};

/**
 * The Calendar on Start: the user's next finalized events, and in the large size a small month and the events they have
 * voted on (loaded by core through the `./CalendarWidget` expose).
 */
export const CalendarWidget = (props: WidgetProps) => {
  const { t } = usePlanningTranslations();
  // The event form is heavy, so it loads on the first click. It stays mounted whatever the widget shows: the new event
  // arrives, and replaces the button, before the form has closed
  const [Form, setForm] = useState<ComponentType<EventModalProps> | null>(null);
  const [isLoadingForm, setIsLoadingForm] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);

  const openForm = async () => {
    setIsLoadingForm(true);
    try {
      const { EventModal } = await import("../EventModal");
      setForm(() => EventModal);
      setIsFormOpen(true);
    } catch {
      toast.failure(t("calendarWidget.formFailed"));
    } finally {
      setIsLoadingForm(false);
    }
  };

  return (
    <>
      <CalendarContent {...props} isAdding={isLoadingForm} onAddEvent={() => void openForm()} />
      {Form && <Form isOpen={isFormOpen} onOpenChange={setIsFormOpen} />}
    </>
  );
};

export default CalendarWidget;
