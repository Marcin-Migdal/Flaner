import type { WidgetProps } from "@flaner/shared/types";
import { ROW_HEIGHT } from "../../getLargeLayout";
import type { UpcomingEvent } from "../../getUpcomingEvents";
import { useAllCount } from "../../useAllCount";
import type { EventTexts } from "../../useEventTexts";
import { EventRow } from "../EventRow";
import { NextEvent } from "../NextEvent";
import { eventListStyles as styles } from "./EventList.styles";

/** In rem, drawn by EventList.styles.ts */
const NEXT_EVENT_HEIGHT = 6;

type EventListProps = {
  events: UpcomingEvent[];
  texts: EventTexts;
  isSmall: boolean;
  contentHeight: number;
  onHeaderChange: WidgetProps["onHeaderChange"];
};

/** The small and the medium widget: the next events, in the small one the first of them large. */
export const EventList = ({ events, texts, isSmall, contentHeight, onHeaderChange }: EventListProps) => {
  // The next event always shows; the rest only as whole rows, so nothing is cut or scrolls
  const capacity = isSmall
    ? 1 + Math.max(0, Math.floor((contentHeight - NEXT_EVENT_HEIGHT) / ROW_HEIGHT))
    : Math.max(1, Math.floor(contentHeight / ROW_HEIGHT));
  useAllCount(events.length, capacity, onHeaderChange);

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
