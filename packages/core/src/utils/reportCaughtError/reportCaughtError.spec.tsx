import { render } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WidgetErrorBoundary } from "../../pages/StartView/components/WidgetErrorBoundary";
import { reportCaughtErrorWith } from "./reportCaughtError";

const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock("@sentry/react", () => ({ captureException }));

const error = new Error("Broken widget");
const Broken = (): ReactNode => {
  throw error;
};

class OtherBoundary extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  override state = { hasFailed: false };
  static getDerivedStateFromError() {
    return { hasFailed: true };
  }
  override render() {
    return this.state.hasFailed ? null : this.props.children;
  }
}

describe("reportCaughtErrorWith", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("leaves a widget's error to its boundary, so the event has the widget and remote tags", () => {
    const report = vi.fn();
    render(
      <WidgetErrorBoundary widgetId="calendar" remote="planning" fallback={null} onError={() => {}}>
        <Broken />
      </WidgetErrorBoundary>,
      { onCaughtError: reportCaughtErrorWith(report) },
    );

    expect(report).not.toHaveBeenCalled();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(error, {
      tags: expect.objectContaining({ scope: "widget", widget: "calendar", remote: "planning" }),
    });
  });

  it("passes on an error caught by any other boundary", () => {
    const report = vi.fn();
    render(
      <OtherBoundary>
        <Broken />
      </OtherBoundary>,
      { onCaughtError: reportCaughtErrorWith(report) },
    );

    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(error, expect.objectContaining({ componentStack: expect.any(String) }));
  });
});
