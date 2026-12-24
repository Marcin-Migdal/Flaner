import { withScope } from "@sentry/react";
import type { RootOptions } from "react-dom/client";
import { WidgetErrorBoundary } from "../../pages/StartView/components/WidgetErrorBoundary";

type CaughtErrorHandler = NonNullable<RootOptions["onCaughtError"]>;

/**
 * React's `onCaughtError` runs before the boundary's `componentDidCatch`, and Sentry takes each error once: a widget's
 * error must already have its tags here. `report` adds the component stack.
 */
export const createCaughtErrorHandler =
  (report: CaughtErrorHandler): CaughtErrorHandler =>
  (error, errorInfo) => {
    const boundary = errorInfo.errorBoundary;
    if (!(boundary instanceof WidgetErrorBoundary)) return report(error, errorInfo);
    withScope((scope) => {
      scope.setTags({ scope: "widget", ...boundary.tagsOf(error) });
      report(error, errorInfo);
    });
  };
