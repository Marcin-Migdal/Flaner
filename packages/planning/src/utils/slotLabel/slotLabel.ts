import { format, parseISO, type Locale } from "date-fns";
import type { ProposedDateSlot } from "../../api/events/types";
import { isSameDaySlot } from "../slotRanking";

const weekday = (date: Date, locale: Locale) => format(date, "EEE", { locale }).replace(/\.$/, "");

/**
 * A slot as the calendar names it: "Fri 18 Dec", "Fri 18 – Sun 20 Dec", "Wed 30 Dec – Fri 1 Jan".
 * `month` is the date-fns month token: "MMM" (short, grid and lists) or "MMMM" (long, the confirmed date).
 */
export const slotLabel = (slot: Pick<ProposedDateSlot, "start" | "end">, locale: Locale, month: "MMM" | "MMMM" = "MMM") => {
  const start = parseISO(slot.start);
  const end = parseISO(slot.end);
  const day = (date: Date, withMonth: boolean) =>
    `${weekday(date, locale)} ${format(date, withMonth ? `d ${month}` : "d", { locale })}`;

  if (isSameDaySlot(slot)) return day(start, true);
  const sameMonth = start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth();
  return `${day(start, !sameMonth)} – ${day(end, true)}`;
};
