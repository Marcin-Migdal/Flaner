import { Card, Skeleton } from "@flaner/ui-components";
import { useTranslation } from "react-i18next";
import { arrangeWidgets, getContentHeight, type GridMode } from "../../../../utils/arrangement";
import { DEFAULT_DASHBOARD, findWidget } from "../../../../widgetRegistry";
import { dashboardGridVariants } from "../DashboardGrid/DashboardGrid.styles";
import { getCell } from "../DashboardGrid/getCell";
import { WidgetSkeleton } from "../WidgetSkeleton";
import { dashboardSkeletonStyles as styles } from "./DashboardSkeleton.styles";

const PLACEHOLDERS = DEFAULT_DASHBOARD.filter(({ id }) => findWidget(id));

/** Nameless frames while the user's arrangement is not known yet: which widgets it holds is not known either. */
export const DashboardSkeleton = ({ mode }: { mode: GridMode }) => {
  const { t } = useTranslation("common");

  return (
    <div role="status" aria-label={t("loading")} className={dashboardGridVariants({ mode })}>
      {arrangeWidgets(PLACEHOLDERS, mode).map(({ id, place, size }) => (
        <Card key={id} padding="none" className={styles.frame} style={getCell(place, mode)}>
          <div className={styles.header}>
            <Skeleton className={styles.icon} />
            <Skeleton className={styles.title} />
          </div>
          <WidgetSkeleton size={size} contentHeight={getContentHeight(place.h, mode)} />
        </Card>
      ))}
    </div>
  );
};
