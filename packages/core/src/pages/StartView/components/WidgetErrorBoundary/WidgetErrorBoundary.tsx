import { logError } from "@flaner/shared/utils";
import { Component, type ReactNode } from "react";

type WidgetErrorBoundaryProps = {
  widgetId: string;
  /** The app the widget comes from */
  remote: string;
  fallback: ReactNode;
  onError: () => void;
  children: ReactNode;
};

/** Keeps a widget that throws, or whose module does not load, inside its own frame. A new `key` tries again. */
export class WidgetErrorBoundary extends Component<WidgetErrorBoundaryProps, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  /** Sentry tags of its errors */
  get tags() {
    return { widget: this.props.widgetId, remote: this.props.remote };
  }

  override componentDidCatch(error: Error) {
    logError("widget", error, { operation: this.props.widgetId, tags: this.tags });
    this.props.onError();
  }

  override render() {
    return this.state.hasFailed ? this.props.fallback : this.props.children;
  }
}
