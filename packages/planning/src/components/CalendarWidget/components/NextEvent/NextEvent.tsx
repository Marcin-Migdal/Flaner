import { OverflowTooltip } from "@flaner/ui-components";
import { Link } from "react-router";
import { eventLink } from "../../eventLink";
import type { UpcomingEvent } from "../../getUpcomingEvents";
import type { EventTexts } from "../../useEventTexts";
import { DateTile } from "../DateTile";
import { nextEventStyles as styles, nextLeftVariants, nextPeopleVariants } from "./NextEvent.styles";

type NextEventProps = { event: UpcomingEvent; texts: EventTexts };

/** The next event shown large (small variant) */
export const NextEvent = ({ event, texts }: NextEventProps) => (
  <OverflowTooltip content={event.name}>
    <Link to={eventLink(event.id)} className={styles.root}>
      <span className={styles.date}>
        <DateTile event={event} texts={texts} size="next" />
      </span>
      <span className={styles.name}>{event.name}</span>
      <span className={styles.meta}>
        <span className={styles.when}>{texts.when(event)}</span>
        <span className={nextPeopleVariants({ isUnderWay: event.isUnderWay })}>{texts.people(event)}</span>
        <span className={styles.lineBreak} />
        <span className={nextLeftVariants({ isUnderWay: event.isUnderWay })}>
          {event.isUnderWay ? texts.t("calendarWidget.underWay") : texts.daysLeft(event)}
        </span>
      </span>
    </Link>
  </OverflowTooltip>
);
