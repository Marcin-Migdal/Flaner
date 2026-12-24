import { useToday } from "@flaner/shared/hooks";
import { MFE_NAMES } from "@flaner/shared/constants";
import type { WidgetProps } from "@flaner/shared/types";
import { Badge, EmptyState, OverflowTooltip } from "@flaner/ui-components";
import { format, getDay, parseISO } from "date-fns";
import { enUS, pl } from "date-fns/locale";
import { CalendarX2 } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router";
import { useGetUserSchedulerEventsRealtimeQuery } from "../../hooks/api/query/useGetUserSchedulerEventsRealtimeQuery";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import {
  calendarWidgetStyles as styles,
  dateDayVariants,
  dateMonthVariants,
  dateTileVariants,
  nextLeftVariants,
  nextPeopleVariants,
} from "./CalendarWidget.styles";
import { daysBetween, getUpcomingEvents, type UpcomingEvent } from "./getUpcomingEvents";

// In rem, drawn by CalendarWidget.styles.ts (`nextItem`, `item`)
const NEXT_EVENT_HEIGHT = 6;
const ROW_HEIGHT = 3;

const QUERY_META = { widget: { id: "calendar", remote: MFE_NAMES.PLANNING } };

const useEventTexts = (today: string) => {
  const { t, i18n } = usePlanningTranslations();
  const locale = i18n.language.startsWith("pl") ? pl : enUS;
  const day = (date: string, pattern: string) => format(parseISO(date), pattern, { locale });

  /** "until Sunday" while under way, the weekday of one day, or the range */
  const when = ({ start, end, isUnderWay }: UpcomingEvent) => {
    if (isUnderWay) {
      const daysToEnd = daysBetween(today, end);
      if (daysToEnd === 0) return t("calendarWidget.endsToday");
      // A weekday names one day only within a week
      if (daysToEnd < 7) return t(`calendarWidget.untilWeekday.${getDay(parseISO(end))}`);
      return t("calendarWidget.untilDate", { date: day(end, "d MMM") });
    }
    if (start === end) return day(start, "EEE");
    const isOneMonth = start.slice(0, 7) === end.slice(0, 7);
    return isOneMonth ? `${day(start, "d")}–${day(end, "d MMM")}` : `${day(start, "d MMM")} – ${day(end, "d MMM")}`;
  };

  const daysLeft = ({ start }: UpcomingEvent) => {
    const days = daysBetween(today, start);
    if (days === 0) return t("calendarWidget.today");
    return days === 1 ? t("calendarWidget.tomorrow") : t("calendarWidget.inDays", { count: days });
  };

  const people = ({ peopleCount }: UpcomingEvent) => ` · ${t("calendarWidget.people", { count: peopleCount })}`;

  return { t, day, when, daysLeft, people };
};

type EventProps = { event: UpcomingEvent; texts: ReturnType<typeof useEventTexts> };

const eventLink = ({ id }: UpcomingEvent) => ({ pathname: "/planning/scheduling", hash: id });

const DateTile = ({ event, texts, size }: EventProps & { size: "next" | "row" }) => (
  <span className={dateTileVariants({ size })}>
    <span className={dateDayVariants({ size })}>{texts.day(event.start, "d")}</span>
    <span className={dateMonthVariants({ size })}>{texts.day(event.start, "MMM")}</span>
  </span>
);

/** The next event shown large (small variant) */
const NextEvent = ({ event, texts }: EventProps) => (
  <OverflowTooltip content={event.name}>
    <Link to={eventLink(event)} className={styles.next}>
      <span className={styles.nextDate}>
        <DateTile event={event} texts={texts} size="next" />
      </span>
      <span className={styles.nextName}>{event.name}</span>
      <span className={styles.nextMeta}>
        <span className={styles.nextWhen}>{texts.when(event)}</span>
        <span className={nextPeopleVariants({ isUnderWay: event.isUnderWay })}>{texts.people(event)}</span>
        <span className={styles.nextBreak} />
        <span className={nextLeftVariants({ isUnderWay: event.isUnderWay })}>
          {event.isUnderWay ? texts.t("calendarWidget.underWay") : texts.daysLeft(event)}
        </span>
      </span>
    </Link>
  </OverflowTooltip>
);

const EventRow = ({ event, texts }: EventProps) => (
  // The date too: the narrowest widget cuts a range across two months
  <OverflowTooltip content={`${event.name} · ${texts.when(event)}`}>
    <Link to={eventLink(event)} className={styles.row}>
      <DateTile event={event} texts={texts} size="row" />
      <span className={styles.rowText}>
        <span className={styles.rowName}>{event.name}</span>
        <span className={styles.rowMeta}>
          {texts.when(event)}
          <span className={styles.rowPeople}>{texts.people(event)}</span>
        </span>
      </span>
      <span className={styles.rowLeft}>
        {event.isUnderWay ? <Badge variant="success">{texts.t("calendarWidget.ongoing")}</Badge> : texts.daysLeft(event)}
      </span>
    </Link>
  </OverflowTooltip>
);

/** The Calendar on Start: the user's next finalized events (loaded by core through the `./CalendarWidget` expose). */
export const CalendarWidget = ({ size = "medium", contentHeight = 0, skeleton = null, isOffline = false, onHeaderChange }: WidgetProps) => {
  const today = useToday();
  const texts = useEventTexts(today);
  const { data, error } = useGetUserSchedulerEventsRealtimeQuery({ meta: QUERY_META });

  const events = data ? getUpcomingEvents(data, today) : [];
  const isSmall = size === "small";
  // The next event always shows; the rest only as whole rows, so nothing is cut or scrolls
  const capacity = isSmall
    ? 1 + Math.max(0, Math.floor((contentHeight - NEXT_EVENT_HEIGHT) / ROW_HEIGHT))
    : Math.max(1, Math.floor(contentHeight / ROW_HEIGHT));
  const allCount = events.length > capacity ? events.length : undefined;

  useEffect(() => {
    onHeaderChange?.(allCount === undefined ? {} : { allCount });
  }, [allCount, onHeaderChange]);

  if (!data && error) throw error;
  // Offline, no events at all may only mean that none are saved on this device
  if (!data || (isOffline && data.length === 0)) return skeleton;

  if (events.length === 0) {
    return <EmptyState size="compact" icon={<CalendarX2 aria-hidden="true" />} title={texts.t("calendarWidget.noneWithDate")} />;
  }

  return (
    <ul className={styles.list}>
      {events.slice(0, capacity).map((event, index) =>
        isSmall && index === 0 ? (
          <li key={event.id} className={styles.nextItem}>
            <NextEvent event={event} texts={texts} />
          </li>
        ) : (
          <li key={event.id} className={styles.item}>
            <EventRow event={event} texts={texts} />
          </li>
        ),
      )}
    </ul>
  );
};

export default CalendarWidget;
