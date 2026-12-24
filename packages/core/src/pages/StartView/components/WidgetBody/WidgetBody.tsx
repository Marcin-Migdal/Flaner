import type { WidgetHeader, WidgetProps } from "@flaner/shared/types";
import { Button, EmptyState } from "@flaner/ui-components";
import { useQueryClient } from "@tanstack/react-query";
import { CloudAlert, Hourglass, WifiOff } from "lucide-react";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useIsOnline } from "../../../../hooks/useIsOnline";
import type { WidgetEntry } from "../../../../widgetRegistry";
import { WidgetErrorBoundary } from "../WidgetErrorBoundary";
import { WidgetSkeleton } from "../WidgetSkeleton";

const SLOW_AFTER = 8000;
/** Offline, data saved on the device still needs a moment to be read */
const OFFLINE_AFTER = 1000;

const OfflineMessage = () => {
  const { t } = useTranslation("common");
  return <EmptyState size="compact" icon={<WifiOff aria-hidden="true" />} title={t("start.widgetOffline")} />;
};

const RefreshMessage = ({ icon, title }: { icon: ReactNode; title: string }) => {
  const { t } = useTranslation("common");
  const refresh = (
    <Button variant="outline" onClick={() => window.location.reload()}>
      {t("start.refreshPage")}
    </Button>
  );
  return <EmptyState size="compact" icon={icon} title={title} action={refresh} />;
};

type FailureProps = { hasRetried: boolean; onRetry: () => void; onReconnect: () => void };

const Failure = ({ hasRetried, onRetry, onReconnect }: FailureProps) => {
  const { t } = useTranslation("common");
  const isOnline = useIsOnline();

  useEffect(() => {
    window.addEventListener("online", onReconnect);
    return () => window.removeEventListener("online", onReconnect);
  }, [onReconnect]);

  if (!isOnline) return <OfflineMessage />;
  const icon = <CloudAlert aria-hidden="true" />;
  if (hasRetried) return <RefreshMessage icon={icon} title={t("start.widgetFailedAgain")} />;
  const retry = (
    <Button variant="outline" onClick={onRetry}>
      {t("start.widgetRetry")}
    </Button>
  );
  return <EmptyState size="compact" icon={icon} title={t("start.widgetFailed")} action={retry} />;
};

type LoadingProps = { overdue: "slow" | "offline" | null; onLoadingChange: (isLoading: boolean) => void; children: ReactNode };

/** The skeleton Start gives a widget. While it is on the screen, the widget counts as loading. */
const Loading = ({ overdue, onLoadingChange, children }: LoadingProps) => {
  const { t } = useTranslation("common");

  useEffect(() => {
    onLoadingChange(true);
    return () => onLoadingChange(false);
  }, [onLoadingChange]);

  if (overdue === "offline") return <OfflineMessage />;
  if (overdue === "slow") return <RefreshMessage icon={<Hourglass aria-hidden="true" />} title={t("start.widgetSlow")} />;
  return children;
};

type WidgetBodyProps = Required<Pick<WidgetProps, "size" | "rows" | "contentHeight">> & {
  widget: WidgetEntry;
  /** Stable between renders */
  onHeaderChange: (header: WidgetHeader) => void;
};

/** The widget's content, or the state it is in instead: loading, slow, failed, failed again, offline (see `WidgetProps`). */
export const WidgetBody = ({ widget, size, rows, contentHeight, onHeaderChange }: WidgetBodyProps) => {
  const isOnline = useIsOnline();
  const [{ attempt, hasRetried }, setRun] = useState({ attempt: 0, hasRetried: false });
  const [isLoading, setIsLoading] = useState(false);
  const [overdue, setOverdue] = useState<LoadingProps["overdue"]>(null);
  const queryClient = useQueryClient();
  const { Component } = widget;
  const reason = isOnline ? "slow" : "offline";

  // One clock for the module and the data: when the widget takes the skeleton over from Suspense, `isLoading` stays true
  useEffect(() => {
    if (!isLoading) return;
    const timer = window.setTimeout(() => setOverdue(reason), reason === "slow" ? SLOW_AFTER : OFFLINE_AFTER);
    return () => {
      window.clearTimeout(timer);
      setOverdue(null);
    };
  }, [isLoading, reason]);

  // An empty answer is in doubt only if it came without a connection, not when the connection dropped later
  const [wasOnline, setWasOnline] = useState(isOnline);
  const [isInDoubt, setIsInDoubt] = useState(!isOnline);
  if (wasOnline !== isOnline) {
    setWasOnline(isOnline);
    setIsInDoubt(!isOnline && isLoading);
  }

  // Back online with nothing to show yet: what its queries answered from an empty cache is asked for again
  useEffect(() => {
    if (!isLoading || isOnline) return;
    return () => {
      if (!navigator.onLine) return;
      void queryClient.resetQueries({ predicate: ({ meta, state }) => meta?.widget?.id === widget.id && state.data !== undefined });
    };
  }, [isLoading, isOnline, queryClient, widget.id]);

  const restart = (retried: boolean) => setRun((run) => ({ attempt: run.attempt + 1, hasRetried: retried }));

  const skeleton = (
    // A message kept from before the connection changed is not shown
    <Loading overdue={overdue === reason ? overdue : null} onLoadingChange={setIsLoading}>
      <WidgetSkeleton size={size} contentHeight={contentHeight} />
    </Loading>
  );

  return (
    <WidgetErrorBoundary
      key={attempt}
      widgetId={widget.id}
      remote={widget.app}
      onError={() => {
        widget.renew();
        onHeaderChange({});
      }}
      fallback={<Failure hasRetried={hasRetried} onRetry={() => restart(true)} onReconnect={() => restart(false)} />}
    >
      <Suspense fallback={skeleton}>
        <Component
          size={size}
          rows={rows}
          contentHeight={contentHeight}
          skeleton={skeleton}
          isOffline={isInDoubt}
          onHeaderChange={onHeaderChange}
        />
      </Suspense>
    </WidgetErrorBoundary>
  );
};
