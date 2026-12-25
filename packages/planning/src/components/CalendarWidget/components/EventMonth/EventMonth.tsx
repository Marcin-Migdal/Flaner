import { Calendar, Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@flaner/ui-components";
import { createContext, useContext, type ComponentProps } from "react";
import { Link } from "react-router";
import { eventLink } from "../../eventLink";
import type { UpcomingEvent } from "../../getUpcomingEvents";
import type { EventTexts } from "../../useEventTexts";
import { eventMonthStyles as styles } from "./EventMonth.styles";

type EventMonthProps = { month: Date; events: UpcomingEvent[]; texts: EventTexts };

type DayCellProps = ComponentProps<NonNullable<NonNullable<ComponentProps<typeof Calendar>["components"]>["Day"]>>;

// The calendar takes a component for its days, which must stay the same between renders
const MonthContext = createContext<Pick<EventMonthProps, "events" | "texts"> | null>(null);

const EventDay = ({ date, children }: { date: string; children: DayCellProps["children"] }) => {
  const context = useContext(MonthContext);
  const events = context?.events.filter(({ start, end }) => start <= date && date <= end) ?? [];
  if (!context || events.length === 0) return children;
  const { texts } = context;
  const title = texts.day(date, "d MMMM");

  if (events.length === 1) {
    return (
      <Link to={eventLink(events[0].id)} aria-label={`${title}: ${events[0].name}`} className={styles.eventDay}>
        {children}
      </Link>
    );
  }
  return (
    <Popover>
      <PopoverTrigger aria-label={`${title}: ${texts.t("calendarWidget.events", { count: events.length })}`} className={styles.eventDay}>
        {children}
      </PopoverTrigger>
      <PopoverContent aria-label={title} className={styles.popover}>
        <PopoverTitle className={styles.popoverTitle}>{title}</PopoverTitle>
        <ul className={styles.popoverList}>
          {events.map((event) => (
            <li key={event.id}>
              <Link to={eventLink(event.id)} className={styles.popoverLink}>
                <span className={styles.popoverName}>{event.name}</span>
                <span className={styles.popoverWhen}>
                  {texts.when(event)}
                  {texts.people(event)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
};

const DayCell = ({ day, modifiers, children, ...props }: DayCellProps) => (
  <td {...props}>{modifiers.hidden ? null : <EventDay date={day.isoDate}>{children}</EventDay>}</td>
);

const COMPONENTS = { Day: DayCell };

/** The small month with the days of events marked: a day opens its event, or a short list when there are several. */
export const EventMonth = ({ month, events, texts }: EventMonthProps) => (
  <MonthContext value={{ events, texts }}>
    <Calendar
      month={month}
      locale={texts.locale}
      hideNavigation
      showOutsideDays={false}
      className={styles.root}
      classNames={styles.classNames}
      components={COMPONENTS}
    />
  </MonthContext>
);
