import { Vote } from "lucide-react";
import type { VotingEvent } from "../../getVotingEvents";
import type { EventTexts } from "../../useEventTexts";
import { ListRow } from "../ListRow";
import { votingRowStyles as styles } from "./VotingRow.styles";

type VotingRowProps = { event: VotingEvent; texts: EventTexts };

export const VotingRow = ({ event, texts }: VotingRowProps) => (
  <ListRow
    eventId={event.id}
    name={event.name}
    tooltip={`${event.name} · ${texts.votes(event)}`}
    tile={
      <span aria-hidden="true" className={styles.tile}>
        <Vote />
      </span>
    }
    meta={texts.votes(event)}
  />
);
