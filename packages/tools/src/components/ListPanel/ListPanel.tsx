import React, { useId } from "react";
import { Card } from "@flaner/ui-components";
import { listPanelStyles as styles } from "./ListPanel.styles";

type ListPanelProps = {
  /** What the list holds and how many, e.g. "Finished spools · 2". */
  title: string;
  /** `<li>` rows. */
  children: React.ReactNode;
};

/** A white panel with a title strip and one list of rows. */
export const ListPanel: React.FC<ListPanelProps> = ({ title, children }) => {
  const titleId = useId();
  return (
    <Card padding="none" className={styles.root}>
      <h2 id={titleId} className={styles.title}>
        {title}
      </h2>
      <ul aria-labelledby={titleId} className={styles.list}>
        {children}
      </ul>
    </Card>
  );
};

export default ListPanel;
