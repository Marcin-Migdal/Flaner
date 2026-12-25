import { logError } from "@flaner/shared/utils";
import { Component, type ReactNode } from "react";

type QuickActionErrorBoundaryProps = {
  /** What failed, for the log: the action's id or the module of its check */
  operation: string;
  fallback: ReactNode;
  children: ReactNode;
};

/** Keeps a form that throws, or whose module does not load, from taking Start down. */
export class QuickActionErrorBoundary extends Component<QuickActionErrorBoundaryProps, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  override componentDidCatch(error: Error) {
    logError("quickAction", error, { operation: this.props.operation });
  }

  override render() {
    return this.state.hasFailed ? this.props.fallback : this.props.children;
  }
}
