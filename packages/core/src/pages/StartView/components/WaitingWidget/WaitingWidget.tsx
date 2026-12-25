import type { WidgetProps } from "@flaner/shared/types";
import { Button, EmptyState, INVITATION_ROW_HEIGHT, OverflowTooltip, TooltipProvider } from "@flaner/ui-components";
import { CircleCheck, CloudAlert, RotateCw } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import type { RenewableProvider } from "../../../../mf";
import { orderWaitingItems } from "../../../../utils/orderWaitingItems";
import { useIsNarrow } from "./useIsNarrow";
import { useMinute } from "./useMinute";
import { useWaitingSources } from "./useWaitingSources";
import { WaitingRow } from "./WaitingRow";
import { WaitingSourceItems } from "./WaitingSourceItems";
import { PARTIAL_HEIGHT, waitingPartialVariants, waitingWidgetStyles as styles } from "./WaitingWidget.styles";

/** "Waiting for you" on Start: the apps say what waits, this widget draws and orders it (see `WaitingItemsProps`). */
export const WaitingWidget = ({ contentHeight = 0, skeleton = null, isOffline = false, onHeaderChange }: WidgetProps) => {
  const { t } = useTranslation("common");
  const { ref, isNarrow } = useIsNarrow();
  const now = useMinute();
  const { sources, onAnswer, isShown, items, lateItems, isPartial, isRetrying, retry, failure } = useWaitingSources(isOffline);
  const ordered = [...orderWaitingItems(items, now), ...orderWaitingItems(lateItems, now)];
  const count = (isShown && ordered.length) || undefined;

  useEffect(() => {
    onHeaderChange?.(count === undefined ? {} : { count });
  }, [count, onHeaderChange]);

  if (failure) throw failure;

  const renderContent = () => {
    if (!isShown) return skeleton;
    if (ordered.length === 0) {
      if (!isPartial) {
        return <EmptyState size="compact" icon={<CircleCheck aria-hidden="true" />} title={t("start.widgets.waiting.empty")} />;
      }
      const retryButton = (
        <Button variant="outline" isBusy={isRetrying} onClick={retry}>
          {t("start.widgetRetry")}
        </Button>
      );
      return (
        <EmptyState
          size="compact"
          icon={<CloudAlert aria-hidden="true" />}
          title={t("start.widgets.waiting.partial")}
          action={retryButton}
        />
      );
    }

    const layout = isNarrow ? "stacked" : "compact";
    // Only whole rows, so nothing is cut or scrolls
    const fitting = Math.floor((contentHeight - (isPartial ? PARTIAL_HEIGHT : 0)) / INVITATION_ROW_HEIGHT[layout]);
    const partialText = t(isNarrow ? "start.widgets.waiting.partialShort" : "start.widgets.waiting.partial");
    return (
      <TooltipProvider>
        <ul className={styles.list}>
          {ordered.slice(0, Math.max(1, fitting)).map((item) => (
            <WaitingRow key={item.id} item={item} layout={layout} now={now} />
          ))}
        </ul>
        {isPartial && (
          <div role="status" className={waitingPartialVariants({ isSlim: fitting < 1 })}>
            {!isNarrow && <CloudAlert aria-hidden="true" className={styles.partialIcon} />}
            <OverflowTooltip content={partialText}>
              <span className={styles.partialText}>{partialText}</span>
            </OverflowTooltip>
            <Button
              variant="ghost"
              size={fitting < 1 ? "icon-xs" : "icon-lg"}
              isBusy={isRetrying}
              aria-label={t("start.widgetRetry")}
              onClick={retry}
            >
              {!isRetrying && <RotateCw aria-hidden="true" />}
            </Button>
          </div>
        )}
      </TooltipProvider>
    );
  };

  return (
    <div ref={ref} className={styles.root}>
      {sources.map((source) => (
        <WaitingSourceItems key={`${source.app}-${source.attempt}`} source={source} onAnswer={onAnswer} />
      ))}
      {renderContent()}
    </div>
  );
};

/** For the catalogue: the widget itself is already here, and each app's module that failed is renewed on its own */
export const waitingWidgetProvider: RenewableProvider<WidgetProps> = { Component: WaitingWidget, renew: () => {} };
