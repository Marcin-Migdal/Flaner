import { cn } from "@flaner/shared/utils";
import { useId, type ReactNode } from "react";
import { splitsPanelStyles as styles } from "./SplitsPanel.styles";

export type SplitsPanelProps = {
  title: string;
  /** Icon buttons at the end of the title strip. */
  tools?: ReactNode;
  className?: string;
  children: ReactNode;
};

/** A list in a split group: a title strip and its rows in one white panel. */
export const SplitsPanel = ({ title, tools, className, children }: SplitsPanelProps) => {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={cn(styles.root, className)}>
      <div className={styles.strip}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {tools}
      </div>
      {children}
    </section>
  );
};
