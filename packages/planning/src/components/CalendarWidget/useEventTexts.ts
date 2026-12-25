import { format, getDay, parseISO } from "date-fns";
import { enUS, pl } from "date-fns/locale";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { daysBetween, type UpcomingEvent } from "./getUpcomingEvents";
import type { VotingEvent } from "./getVotingEvents";

/** The widget's texts and dates in the user's language */
export const useEventTexts = (today: string) => {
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

  const votes = ({ votedCount, peopleCount, deadline }: VotingEvent) => {
    const voted = t("calendarWidget.voted", { voted: votedCount, total: peopleCount });
    return deadline ? `${voted} · ${t("calendarWidget.untilDate", { date: day(deadline, "d MMM") })}` : voted;
  };

  const people = ({ peopleCount }: UpcomingEvent) => ` · ${t("calendarWidget.people", { count: peopleCount })}`;

  return { t, locale, day, when, daysLeft, people, votes };
};

export type EventTexts = ReturnType<typeof useEventTexts>;
