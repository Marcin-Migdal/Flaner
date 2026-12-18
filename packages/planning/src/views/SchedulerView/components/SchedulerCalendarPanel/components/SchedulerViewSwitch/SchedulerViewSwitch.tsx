import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import { schedulerViewOptionVariants, schedulerViewSwitchStyles as styles } from "./SchedulerViewSwitch.styles";

export type SchedulerCalendarView = "month" | "grid";

const VIEWS: SchedulerCalendarView[] = ["month", "grid"];

export type SchedulerViewSwitchProps = {
  view: SchedulerCalendarView;
  onViewChange: (view: SchedulerCalendarView) => void;
};

/** Month / Availability; on a phone only the first letters show */
export const SchedulerViewSwitch = ({ view, onViewChange }: SchedulerViewSwitchProps) => {
  const { t } = usePlanningTranslations();

  return (
    <div role="group" aria-label={t("scheduler.views.switch")} className={styles.root}>
      {VIEWS.map((option) => {
        const label = t(`scheduler.views.${option}`);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={view === option}
            aria-label={label}
            className={schedulerViewOptionVariants({ isActive: view === option })}
            onClick={() => onViewChange(option)}
          >
            <span aria-hidden="true" className="sm:hidden">
              {label.charAt(0).toUpperCase()}
            </span>
            <span aria-hidden="true" className="max-sm:hidden">
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
};
