import { Badge } from "@flaner/ui-components";
import type { UpcomingEvent } from "../../getUpcomingEvents";
import type { EventTexts } from "../../useEventTexts";
import { DateTile } from "../DateTile";
import { ListRow } from "../ListRow";
import { eventRowStyles as styles } from "./EventRow.styles";

type EventRowProps = { event: UpcomingEvent; texts: EventTexts };

export const EventRow = ({ event, texts }: EventRowProps) => (
  <ListRow
    eventId={event.id}
    name={event.name}
    // The date too: the narrowest widget cuts a range across two months
    tooltip={`${event.name} · ${texts.when(event)}`}
    tile={<DateTile event={event} texts={texts} size="row" />}
    meta={
      <>
        {texts.when(event)}
        <span className={styles.people}>{texts.people(event)}</span>
      </>
    }
    trailing={
      <span className={styles.left}>
        {event.isUnderWay ? <Badge variant="success">{texts.t("calendarWidget.ongoing")}</Badge> : texts.daysLeft(event)}
      </span>
    }
  />
);
