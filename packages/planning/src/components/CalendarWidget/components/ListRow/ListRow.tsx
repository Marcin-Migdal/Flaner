import { OverflowTooltip } from "@flaner/ui-components";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { eventLink } from "../../eventLink";
import { listRowStyles as styles } from "./ListRow.styles";

type ListRowProps = {
  eventId: string;
  name: string;
  /** The full text, shown while the row cuts something */
  tooltip: string;
  tile: ReactNode;
  meta: ReactNode;
  trailing?: ReactNode;
};

/** A row leading to an event: a tile, its name and a line under it. */
export const ListRow = ({ eventId, name, tooltip, tile, meta, trailing }: ListRowProps) => (
  <OverflowTooltip content={tooltip}>
    <Link to={eventLink(eventId)} className={styles.root}>
      {tile}
      <span className={styles.text}>
        <span className={styles.name}>{name}</span>
        <span className={styles.meta}>{meta}</span>
      </span>
      {trailing}
    </Link>
  </OverflowTooltip>
);
