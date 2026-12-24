import { logError } from "@flaner/shared/utils";
import { Component, type ReactNode } from "react";
import { widgetErrorBoundaryStyles } from "./WidgetErrorBoundary.styles";

type WidgetErrorBoundaryProps = { widgetId: string; message: string; children: ReactNode };

/** Keeps a widget that throws, or whose module does not load, inside its own frame. */
export class WidgetErrorBoundary extends Component<WidgetErrorBoundaryProps, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  override componentDidCatch(error: Error) {
    logError("widget", error, { operation: this.props.widgetId });
  }

  override render() {
    if (this.state.hasFailed) return <p className={widgetErrorBoundaryStyles.message}>{this.props.message}</p>;
    return this.props.children;
  }
}
