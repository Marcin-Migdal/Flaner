import type { RootOptions } from "react-dom/client";
import { WidgetErrorBoundary } from "../../pages/StartView/components/WidgetErrorBoundary";

type CaughtErrorHandler = NonNullable<RootOptions["onCaughtError"]>;

/**
 * React's `onCaughtError` runs before the boundary's `componentDidCatch`, and Sentry takes each error once. A widget's
 * error is left to its boundary, which adds the `widget` and `remote` tags.
 */
export const reportCaughtErrorWith =
  (report: CaughtErrorHandler): CaughtErrorHandler =>
  (error, errorInfo) => {
    if (errorInfo.errorBoundary instanceof WidgetErrorBoundary) return;
    report(error, errorInfo);
  };
