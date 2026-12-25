import type { WaitingItem } from "@flaner/shared/types";
import { cn } from "@flaner/shared/utils";
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, FilterChips, TooltipProvider } from "@flaner/ui-components";
import { CloudAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { WaitingCount } from "../WaitingCount";
import { useIsNarrow } from "./useIsNarrow";
import { useWaitingFilter } from "./useWaitingFilter";
import { WaitingEmpty, type WaitingPartialProps } from "./WaitingEmpty";
import { waitingListDialogStyles as styles } from "./WaitingListDialog.styles";
import { WaitingRow } from "./WaitingRow";

/** The window never gets lower than it opened: the next button would slide away from under the pointer */
const keepOpeningHeight = (node: HTMLDivElement | null) => {
  if (node) node.style.minHeight = `min(${node.offsetHeight}px, calc(100dvh - 40px))`;
};

type WaitingListBodyProps = WaitingPartialProps & {
  /** All that waits, in order: the same items as in the widget */
  items: WaitingItem[];
  /** See `WaitingRow` */
  now: number;
};

/** Mounted with the window's content, so each time it opens the filter starts from everything */
const WaitingListBody = ({ items, now, ...partial }: WaitingListBodyProps) => {
  const { t } = useTranslation("common");
  const { chips, shown } = useWaitingFilter(items);
  const { ref, isNarrow } = useIsNarrow();

  const renderList = () => (
    <TooltipProvider>
      {chips && <FilterChips {...chips} />}
      {/* Above the list, whose end may be far below */}
      {partial.isPartial && (
        <div role="status" className={styles.partial}>
          <CloudAlert aria-hidden="true" className={styles.partialIcon} />
          <span className={styles.partialText}>{t("start.widgets.waiting.partial")}</span>
          <Button variant="outline" size="sm" isBusy={partial.isRetrying} onClick={partial.onRetry}>
            {t("start.widgetRetry")}
          </Button>
        </div>
      )}
      <ul className={cn(styles.list, isNarrow && styles.listStacked)}>
        {shown.map((item) => (
          <WaitingRow key={item.id} item={item} layout={isNarrow ? "stacked" : "list"} now={now} />
        ))}
      </ul>
    </TooltipProvider>
  );

  return (
    <div ref={ref} className={styles.body}>
      {items.length > 0 ? (
        renderList()
      ) : (
        <div className={styles.empty}>
          <WaitingEmpty {...partial} />
        </div>
      )}
    </div>
  );
};

type WaitingListDialogProps = WaitingListBodyProps & {
  open: boolean;
  onClose: () => void;
  /** Once the window is gone: the moment to give the focus back */
  onClosed: () => void;
};

/** The full list of "Waiting for you", a bottom sheet on a phone. Unlike the widget it scrolls. */
export const WaitingListDialog = ({ open, onClose, onClosed, ...body }: WaitingListDialogProps) => {
  const { t } = useTranslation("common");
  const count = body.items.length;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent
        ref={keepOpeningHeight}
        aria-describedby={undefined}
        className={styles.content}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <DialogHeader>
          <div className={styles.heading}>
            <DialogTitle className={styles.title}>{t("start.widgets.waiting.name")}</DialogTitle>
            {count > 0 && <WaitingCount count={count} />}
          </div>
        </DialogHeader>
        <WaitingListBody {...body} />
      </DialogContent>
    </Dialog>
  );
};
