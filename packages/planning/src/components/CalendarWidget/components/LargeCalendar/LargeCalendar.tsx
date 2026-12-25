import type { WidgetProps } from "@flaner/shared/types";
import { parseISO } from "date-fns";
import { useId } from "react";
import { useIsWide } from "../../../../hooks/useIsWide";
import { getLargeLayout } from "../../getLargeLayout";
import type { UpcomingEvent } from "../../getUpcomingEvents";
import type { VotingEvent } from "../../getVotingEvents";
import type { EventTexts } from "../../useEventTexts";
import { useAllCount } from "../../useAllCount";
import { EventMonth } from "../EventMonth";
import { EventRow } from "../EventRow";
import { VotingRow } from "../VotingRow";
import { largeCalendarStyles as styles, largeMonthVariants, largeVariants } from "./LargeCalendar.styles";

/** In rem: the month (14rem), a gap and a list whose rows still show the days left */
const WIDE_FROM = 35;

type LargeCalendarProps = {
  events: UpcomingEvent[];
  votings: VotingEvent[];
  texts: EventTexts;
  today: string;
  contentHeight: number;
  onHeaderChange: WidgetProps["onHeaderChange"];
};

/** The large widget: events, the small month (beside them, or under them when narrow) and voting in progress. */
export const LargeCalendar = ({ events, votings, texts, today, contentHeight, onHeaderChange }: LargeCalendarProps) => {
  const { ref, isWide } = useIsWide(WIDE_FROM);
  const votingId = useId();
  const next = events.at(0);
  // An event under way can have begun in a month that is over
  const month = next && parseISO(next.start < today ? today : next.start);
  const layout = getLargeLayout({ contentHeight, isWide, month, eventCount: events.length, votingCount: votings.length });

  useAllCount(events.length, layout.events, onHeaderChange);

  return (
    <div ref={ref} className={largeVariants({ isBeside: isWide && layout.hasMonth })}>
      {next ? (
        <ul className={styles.list}>
          {events.slice(0, layout.events).map((event) => (
            <li key={event.id} className={styles.item}>
              <EventRow event={event} texts={texts} />
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.noneWithDate}>{texts.t("calendarWidget.noneWithDate")}</p>
      )}
      {month && layout.hasMonth && (
        <div className={largeMonthVariants({ isBeside: isWide })}>
          <EventMonth month={month} events={events} texts={texts} />
        </div>
      )}
      {layout.votings > 0 && (
        <section aria-labelledby={votingId}>
          <h3 id={votingId} className={styles.votingTitle}>
            {texts.t("calendarWidget.votingInProgress")}
            {layout.votings < votings.length && ` (${votings.length})`}
          </h3>
          <ul className={styles.list}>
            {votings.slice(0, layout.votings).map((event) => (
              <li key={event.id} className={styles.item}>
                <VotingRow event={event} texts={texts} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
