import { dateDayVariants, dateMonthVariants, dateTileVariants } from "./DateTile.styles";
import type { UpcomingEvent } from "../../getUpcomingEvents";
import type { EventTexts } from "../../useEventTexts";

type DateTileProps = { event: UpcomingEvent; texts: EventTexts; size: "next" | "row" };

export const DateTile = ({ event, texts, size }: DateTileProps) => (
  <span className={dateTileVariants({ size })}>
    <span className={dateDayVariants({ size })}>{texts.day(event.start, "d")}</span>
    <span className={dateMonthVariants({ size })}>{texts.day(event.start, "MMM")}</span>
  </span>
);
