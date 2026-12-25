import type { WidgetProps } from "@flaner/shared/types";
import { toast } from "@flaner/shared/utils";
import { Button, FilterChips, INVITATION_ROW_HEIGHT, OverflowTooltip, TooltipProvider } from "@flaner/ui-components";
import { CloudAlert, RotateCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { RenewableProvider } from "../../../../mf";
import { orderWaitingItems } from "../../../../utils/orderWaitingItems";
import { useHeight } from "./useHeight";
import { useIsNarrow } from "./useIsNarrow";
import { useMinute } from "./useMinute";
import { useWaitingFilter } from "./useWaitingFilter";
import { useWaitingSources } from "./useWaitingSources";
import { WaitingEmpty } from "./WaitingEmpty";
import type * as WaitingListModule from "./WaitingListDialog";
import { WaitingRow } from "./WaitingRow";
import { WaitingSourceItems } from "./WaitingSourceItems";
import { PARTIAL_HEIGHT, waitingPartialVariants, waitingWidgetStyles as styles } from "./WaitingWidget.styles";

/** From this many grid rows a medium or large widget has room for the filters */
const FILTER_FROM_ROWS = 4;

/** Loaded once somebody opens it */
const loadFullList = () => import("./WaitingListDialog");

/** "Waiting for you" on Start: the apps say what waits, this widget draws and orders it (see `WaitingItemsProps`). */
export const WaitingWidget = ({
  size = "small",
  rows = 0,
  contentHeight = 0,
  skeleton = null,
  isOffline = false,
  onHeaderChange,
}: WidgetProps) => {
  const { t } = useTranslation("common");
  const { ref, isNarrow } = useIsNarrow();
  const now = useMinute();
  const { sources, onAnswer, isShown, items, lateItems, isPartial, isRetrying, retry, failure } = useWaitingSources(isOffline);
  const ordered = [...orderWaitingItems(items, now), ...orderWaitingItems(lateItems, now)];
  const count = (isShown && ordered.length) || undefined;
  const { chips, shown } = useWaitingFilter(ordered, size !== "small" && rows >= FILTER_FROM_ROWS);
  const { ref: chipsRef, height: chipsHeight } = useHeight();

  const layout = isNarrow ? "stacked" : "compact";
  // Only whole rows, so nothing is cut or scrolls
  const fitting = Math.floor(
    (contentHeight - chipsHeight - (isPartial ? PARTIAL_HEIGHT : 0)) / INVITATION_ROW_HEIGHT[layout],
  );
  const visibleCount = Math.max(1, fitting);
  // Whatever is filtered here, the full list opens with everything
  const allCount = count && count > visibleCount ? count : undefined;

  const [fullList, setFullList] = useState<typeof WaitingListModule | null>(null);
  const [isFullListOpen, setIsFullListOpen] = useState(false);
  const openerRef = useRef<HTMLElement>(null);
  const onOpenAll = useCallback(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    loadFullList().then(
      (module) => {
        // Edit mode may have started meanwhile, where nothing in a widget works
        if (!ref.current || ref.current.closest("[inert]")) return;
        setFullList(module);
        setIsFullListOpen(true);
      },
      () => toast.failure(t("start.widgets.waiting.listFailed")),
    );
  }, [ref, t]);
  // A retry in the window may take the widget back to its skeleton: once it was opened the title stays a button, for the
  // focus to return to
  const canOpenAll = isShown || fullList !== null;

  useEffect(() => {
    onHeaderChange?.({ count, allCount, onOpenAll: canOpenAll ? onOpenAll : undefined });
  }, [count, allCount, canOpenAll, onOpenAll, onHeaderChange]);

  if (failure) throw failure;

  const renderContent = () => {
    if (!isShown) return skeleton;
    if (ordered.length === 0) return <WaitingEmpty isPartial={isPartial} isRetrying={isRetrying} onRetry={retry} />;

    const partialText = t(isNarrow ? "start.widgets.waiting.partialShort" : "start.widgets.waiting.partial");
    return (
      <TooltipProvider>
        {chips && <FilterChips {...chips} ref={chipsRef} className={styles.filter} />}
        <ul className={styles.list}>
          {shown.slice(0, visibleCount).map((item) => (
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
      {fullList && (
        <fullList.WaitingListDialog
          items={ordered}
          now={now}
          isPartial={isPartial}
          isRetrying={isRetrying}
          onRetry={retry}
          open={isFullListOpen}
          onClose={() => setIsFullListOpen(false)}
          onClosed={() => openerRef.current?.focus()}
        />
      )}
    </div>
  );
};

/** For the catalogue: the widget itself is already here, and each app's module that failed is renewed on its own */
export const waitingWidgetProvider: RenewableProvider<WidgetProps> = { Component: WaitingWidget, renew: () => {} };
