import { MFE_NAMES } from "@flaner/shared/constants";
import type { WaitingItem, WaitingItemsProps, WidgetProps } from "@flaner/shared/types";
import { EmptyState, INVITATION_ROW_HEIGHT, TooltipProvider } from "@flaner/ui-components";
import { CircleCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { renewableProvider, type RenewableProvider } from "../../../../mf";
import { useIsNarrow } from "./useIsNarrow";
import { WaitingRow } from "./WaitingRow";
import { waitingWidgetStyles as styles } from "./WaitingWidget.styles";

const community = renewableProvider<WaitingItemsProps>(MFE_NAMES.COMMUNITY, "WaitingItems");

/** "Waiting for you" on Start: the apps say what waits, this widget draws and orders it (see `WaitingItemsProps`). */
export const WaitingWidget = ({ contentHeight = 0, skeleton = null, isOffline = false, onHeaderChange }: WidgetProps) => {
  const { t } = useTranslation("common");
  const { ref, isNarrow } = useIsNarrow();
  const [reported, setItems] = useState<WaitingItem[]>();
  const { Component: CommunityItems } = community;

  // Offline, nothing waiting may only mean that nothing is saved on this device
  const items = isOffline && reported?.length === 0 ? undefined : reported;
  const count = items?.length || undefined;

  useEffect(() => {
    onHeaderChange?.(count === undefined ? {} : { count });
  }, [count, onHeaderChange]);

  const renderContent = () => {
    if (!items) return skeleton;
    if (items.length === 0) {
      return <EmptyState size="compact" icon={<CircleCheck aria-hidden="true" />} title={t("start.widgets.waiting.empty")} />;
    }
    const layout = isNarrow ? "stacked" : "compact";
    // Only whole rows, so nothing is cut or scrolls
    const capacity = Math.max(1, Math.floor(contentHeight / INVITATION_ROW_HEIGHT[layout]));
    const shown = [...items].sort((a, b) => b.date - a.date).slice(0, capacity);
    return (
      <TooltipProvider>
        <ul className={styles.list}>
          {shown.map((item) => (
            <WaitingRow key={item.id} item={item} layout={layout} />
          ))}
        </ul>
      </TooltipProvider>
    );
  };

  return (
    <div ref={ref} className={styles.root}>
      <CommunityItems onItemsChange={setItems} />
      {renderContent()}
    </div>
  );
};

/** For the catalogue: the widget is already here, so a retry loads the apps' modules again */
export const waitingWidgetProvider: RenewableProvider<WidgetProps> = {
  Component: WaitingWidget,
  renew: community.renew,
};
