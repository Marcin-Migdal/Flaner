import type { WidgetProps } from "@flaner/shared/types";
import { Skeleton } from "@flaner/ui-components";
import { widgetSkeletonStyles as styles } from "./WidgetSkeleton.styles";

/** Height of one skeleton row in rem (`row` in the styles) */
const ROW_HEIGHT = 3;
const MAX_ROWS = 4;

/** The usual shape of a widget: one large item when small, otherwise as many list rows as fit. */
export const WidgetSkeleton = ({ size, contentHeight }: Required<Pick<WidgetProps, "size" | "contentHeight">>) => {
  if (size === "small") {
    return (
      <div className={styles.lead}>
        <div className={styles.leadTop}>
          <Skeleton className={styles.leadTile} />
          <div className={styles.rowTexts}>
            <Skeleton className={styles.leadTitle} />
            <Skeleton className={styles.leadText} />
          </div>
        </div>
        <Skeleton className={styles.leadText} />
      </div>
    );
  }

  const rows = Math.min(MAX_ROWS, Math.floor(contentHeight / ROW_HEIGHT));
  return (
    <div className={styles.list}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={styles.row}>
          <Skeleton className={styles.rowTile} />
          <div className={styles.rowTexts}>
            <Skeleton className={styles.rowTitle} />
            <Skeleton className={styles.rowText} />
          </div>
        </div>
      ))}
    </div>
  );
};
