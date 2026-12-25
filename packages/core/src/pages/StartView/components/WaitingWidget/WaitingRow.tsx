import type { WaitingItem } from "@flaner/shared/types";
import { Avatar, InvitationRow, type InvitationRowProps } from "@flaner/ui-components";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { useAnswerWaitingItemMutation } from "../../../../hooks";
import { getHoursLeft } from "../../../../utils/orderWaitingItems";
import { waitingRowStyles as styles } from "./WaitingRow.styles";

const Leading = ({ leading }: Pick<WaitingItem, "leading">) => {
  if ("avatar" in leading) return <Avatar name={leading.avatar.name} src={leading.avatar.url} className={styles.avatar} />;
  return (
    <span className={styles.tile}>
      <leading.Icon aria-hidden="true" />
    </span>
  );
};

type WaitingRowProps = Pick<InvitationRowProps, "layout"> & {
  item: WaitingItem;
  /** The current time (ms), for the time left */
  now: number;
};

/** One waiting item, answered in place; one that closes soon says how much time is left. The app's listener drops an answered row; a failure shows the global error toast. */
export const WaitingRow = ({ item, layout, now }: WaitingRowProps) => {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const { mutate, isPending, variables } = useAnswerWaitingItemMutation();
  const { action, to } = item;
  const hoursLeft = getHoursLeft(item, now);
  const timeLeft =
    hoursLeft === 0 ? t("start.widgets.waiting.lastHour") : t("start.widgets.waiting.hoursLeft", { hours: hoursLeft });
  const row = {
    layout,
    name: item.title,
    amount: item.amount,
    meta: hoursLeft === undefined ? item.description : <span className={styles.timeLeft}>{timeLeft}</span>,
    leading: <Leading leading={item.leading} />,
    link: <Link to={to} />,
  };

  if (action.type === "open") {
    return <InvitationRow {...row} kind="review" reviewLabel={action.label} onReview={() => navigate(to)} />;
  }
  return (
    <InvitationRow
      {...row}
      kind="respond"
      busy={isPending ? variables.answer : undefined}
      onAccept={() => mutate({ action, answer: "accept" })}
      onDecline={() => mutate({ action, answer: "decline" })}
    />
  );
};
