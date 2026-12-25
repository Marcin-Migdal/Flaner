import { useAuth } from "@flaner/shared/context";
import { useState } from "react";
import type { DashboardDoc } from "../../api/dashboards";
import { useDismissWidgetsMutation } from "../../hooks";
import type { DashboardWidget } from "../../utils/arrangement";
import { getNewWidgets } from "../../utils/releases";
import { FIRST_WIDGETS, WIDGETS } from "../../widgetRegistry";

/** The widgets to announce. `saved` is undefined until it is known; `widgets` are the ones on the dashboard. */
export const useNewWidgets = (saved: DashboardDoc | undefined, widgets: DashboardWidget[]) => {
  const { user } = useAuth();
  const { mutate } = useDismissWidgetsMutation();
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const announced = saved
    ? getNewWidgets(WIDGETS, {
        neverNew: FIRST_WIDGETS,
        createdAt: user?.accountCreatedAt,
        onDashboard: widgets.map(({ id }) => id),
        dismissed: saved.dismissedWidgets ?? [],
      })
    : [];

  return {
    announced,
    /** The ones whose announcement was dismissed since Start opened: the list of widgets still marks them as new */
    dismissedIds,
    /** Without an announcement it writes nothing */
    dismiss: () => {
      if (announced.length === 0) return;
      const ids = announced.map(({ id }) => id);
      setDismissedIds(ids);
      mutate(ids);
    },
  };
};
