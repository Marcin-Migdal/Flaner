import type { WaitingItem } from "@flaner/shared/types";
import { Avatar, InvitationRow, type InvitationRowProps } from "@flaner/ui-components";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { useAnswerWaitingItemMutation, type AnswerAction } from "../../../../hooks";
import { getHoursLeft } from "../../../../utils/orderWaitingItems";
import { waitingLeadingVariants, waitingRowStyles as styles } from "./WaitingRow.styles";

type WaitingRowProps = Pick<InvitationRowProps, "layout"> & {
  item: WaitingItem;
  /** The current time (ms), for the time left */
  now: number;
};

const Leading = ({ leading, layout }: Pick<WaitingRowProps, "layout"> & Pick<WaitingItem, "leading">) => {
  const className = waitingLeadingVariants({ layout, kind: "avatar" in leading ? "avatar" : "tile" });
  if ("avatar" in leading) return <Avatar name={leading.avatar.name} src={leading.avatar.url} className={className} />;
  return (
    <span className={className}>
      <leading.Icon aria-hidden="true" />
    </span>
  );
};

type AnswerRowProps = {
  id: string;
  action: AnswerAction;
  row: Pick<InvitationRowProps, "layout" | "name" | "amount" | "meta" | "leading" | "link">;
};

/** The app's listener drops an answered row; a failure shows the global error toast. */
const AnswerRow = ({ id, action, row }: AnswerRowProps) => {
  const { answer, answering } = useAnswerWaitingItemMutation(id, action);
  return (
    <InvitationRow
      {...row}
      kind="respond"
      busy={answering}
      onAccept={() => answer("accept")}
      onDecline={() => answer("decline")}
    />
  );
};

/** One waiting item, answered in place or with one button to its details; one that closes soon says how much time is left. */
export const WaitingRow = ({ item, layout, now }: WaitingRowProps) => {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const { action, to } = item;
  const hoursLeft = getHoursLeft(item, now);
  const timeLeft =
    hoursLeft === 0 ? t("start.widgets.waiting.lastHour") : t("start.widgets.waiting.hoursLeft", { hours: hoursLeft });
  const row = {
    layout,
    name: item.title,
    amount: item.amount,
    meta: hoursLeft === undefined ? item.description : <span className={styles.timeLeft}>{timeLeft}</span>,
    leading: <Leading leading={item.leading} layout={layout} />,
    link: <Link to={to} />,
  };

  if (action.type === "answer") return <AnswerRow id={item.id} action={action} row={row} />;
  return <InvitationRow {...row} kind="review" reviewLabel={action.label} onReview={() => navigate(to)} />;
};
