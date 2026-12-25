import type { MfeName } from "@flaner/shared/constants";
import { Suspense, useCallback } from "react";
import type { WaitingItem } from "@flaner/shared/types";
import { WidgetErrorBoundary } from "../WidgetErrorBoundary";
import type { WaitingAnswerState, WaitingSource } from "./useWaitingSources";

type WaitingSourceItemsProps = {
  source: WaitingSource;
  /** Stable between renders */
  onAnswer: (app: MfeName, answer: WaitingAnswerState) => void;
};

/** One app's module: it draws nothing, and its failure does not touch the other apps' items. A new `key` tries again. */
export const WaitingSourceItems = ({ source: { app, provider }, onAnswer }: WaitingSourceItemsProps) => {
  const { Component } = provider;
  const onItemsChange = useCallback((items: WaitingItem[] | undefined) => onAnswer(app, { items }), [app, onAnswer]);

  return (
    <WidgetErrorBoundary
      widgetId="waiting"
      remote={app}
      fallback={null}
      onError={(error) => {
        provider.renew();
        onAnswer(app, { error });
      }}
    >
      <Suspense fallback={null}>
        <Component onItemsChange={onItemsChange} />
      </Suspense>
    </WidgetErrorBoundary>
  );
};
