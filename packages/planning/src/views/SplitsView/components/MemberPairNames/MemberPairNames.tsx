import { OverflowTooltip } from "@flaner/ui-components";
import { memberPairNamesStyles as styles } from "./MemberPairNames.styles";

export type MemberPairNamesProps = {
  from: string;
  to: string;
};

/** "anna → You", each name cut off on its own, with both in full in a tooltip. */
export const MemberPairNames = ({ from, to }: MemberPairNamesProps) => (
  <OverflowTooltip content={`${from} → ${to}`}>
    <span className={styles.root}>
      <span className={styles.name}>{from}</span>
      <span>→</span>
      <span className={styles.name}>{to}</span>
    </span>
  </OverflowTooltip>
);
