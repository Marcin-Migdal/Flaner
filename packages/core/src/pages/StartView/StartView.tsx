import { useToday } from "@flaner/shared/hooks";
import { PageHeader } from "@flaner/ui-components";
import { format, parseISO } from "date-fns";
import { enUS, pl } from "date-fns/locale";
import { House } from "lucide-react";
import { useTranslation } from "react-i18next";
import { DEFAULT_DASHBOARD, DEFAULT_QUICK_ACTIONS } from "../../widgetRegistry";
import { DashboardGrid } from "./components/DashboardGrid";
import { QuickActions } from "./components/QuickActions";
import { startViewStyles } from "./StartView.styles";

export function StartView() {
  const { t, i18n } = useTranslation("common");
  const today = useToday();
  const locale = i18n.language.startsWith("pl") ? pl : enUS;

  return (
    <div className={startViewStyles.root}>
      <PageHeader icon={<House />} title={t("start.title")} description={format(parseISO(today), "EEEE, d MMMM", { locale })} />
      <QuickActions ids={DEFAULT_QUICK_ACTIONS} />
      <DashboardGrid widgets={DEFAULT_DASHBOARD} />
    </div>
  );
}

export default StartView;
