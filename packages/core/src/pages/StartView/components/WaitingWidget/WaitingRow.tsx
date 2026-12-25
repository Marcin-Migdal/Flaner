import type { WaitingItem } from "@flaner/shared/types";
import { Avatar, InvitationRow, type InvitationRowProps } from "@flaner/ui-components";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { useAnswerWaitingItemMutation } from "../../../../hooks";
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

/** One waiting item, answered in place; one that closes soon says how much time is left. The app's listener drops an answered row; a failure shows the global error toast. */
export const WaitingRow = ({ item, layout, now }: WaitingRowProps) => {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const { answer, answering } = useAnswerWaitingItemMutation(item);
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

  if (action.type === "open") {
    return <InvitationRow {...row} kind="review" reviewLabel={action.label} onReview={() => navigate(to)} />;
  }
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
