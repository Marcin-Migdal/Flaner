import { Button, EmptyState } from "@flaner/ui-components";
import { CircleCheck, CloudAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

export type WaitingPartialProps = {
  /** An app has not said what waits */
  isPartial: boolean;
  isRetrying: boolean;
  onRetry: () => void;
};

/** In place of the list: nothing waits, or that is not known because an app is missing. */
export const WaitingEmpty = ({ isPartial, isRetrying, onRetry }: WaitingPartialProps) => {
  const { t } = useTranslation("common");
  if (!isPartial) {
    return <EmptyState size="compact" icon={<CircleCheck aria-hidden="true" />} title={t("start.widgets.waiting.empty")} />;
  }
  const retryButton = (
    <Button variant="outline" isBusy={isRetrying} onClick={onRetry}>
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
};
