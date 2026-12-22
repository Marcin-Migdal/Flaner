import { Avatar } from "@flaner/ui-components";
import type { SplitGroupMember } from "../../../../hooks/useSplitGroupMembers";
import { memberPairAvatarsStyles as styles, receiverAvatarVariants } from "./MemberPairAvatars.styles";

export type MemberPairAvatarsProps = {
  from: SplitGroupMember;
  to: SplitGroupMember;
  fromName: string;
  toName: string;
  /** On a narrow panel only the payer's avatar stays, so the names get the room. */
  payerOnlyWhenNarrow?: boolean;
};

/** Who pays whom as two overlapping avatars; the names stand next to them (`MemberPairNames`). */
export const MemberPairAvatars = ({ from, to, fromName, toName, payerOnlyWhenNarrow = false }: MemberPairAvatarsProps) => (
  <span className={styles.root} aria-hidden="true">
    <Avatar className={styles.avatar} fallbackClassName={styles.fallback} name={fromName} src={from.avatarUrl} />
    <Avatar
      className={receiverAvatarVariants({ hiddenWhenNarrow: payerOnlyWhenNarrow })}
      fallbackClassName={styles.fallback}
      name={toName}
      src={to.avatarUrl}
    />
  </span>
);
