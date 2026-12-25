import { logError } from "@flaner/shared/utils";
import { Component, type ReactNode } from "react";
import { RemoteLoadError } from "../../../../mf";

type WidgetErrorBoundaryProps = {
  widgetId: string;
  /** The app the widget comes from */
  remote: string;
  fallback: ReactNode;
  onError: (error: Error) => void;
  children: ReactNode;
};

/** Keeps a widget that throws, or whose module does not load, inside its own frame. A new `key` tries again. */
export class WidgetErrorBoundary extends Component<WidgetErrorBoundaryProps, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  /** Sentry tags of an error it caught (React types what is thrown as `unknown`) */
  tagsOf(error: unknown) {
    const { widgetId, remote } = this.props;
    // "Waiting for you" gathers from several apps: when none loaded, the first one is named
    return { widget: widgetId, remote: error instanceof RemoteLoadError ? error.remote : remote };
  }

  override componentDidCatch(error: Error) {
    logError("widget", error, { operation: this.props.widgetId, tags: this.tagsOf(error) });
    this.props.onError(error);
  }

  override render() {
    return this.state.hasFailed ? this.props.fallback : this.props.children;
  }
}
