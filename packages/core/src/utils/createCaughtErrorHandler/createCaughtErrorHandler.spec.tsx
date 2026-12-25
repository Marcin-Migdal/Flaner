import { render } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RemoteLoadError } from "../../mf";
import { WidgetErrorBoundary } from "../../pages/StartView/components/WidgetErrorBoundary";
import { createCaughtErrorHandler } from "./createCaughtErrorHandler";

/** Sentry's current scope, as far as tags go */
const { scopeTags, withScope } = vi.hoisted(() => {
  const scopeTags: { current: Record<string, string> } = { current: {} };
  const withScope = (callback: (scope: { setTags: (tags: Record<string, string>) => void }) => void) => {
    callback({ setTags: (tags) => (scopeTags.current = tags) });
    scopeTags.current = {};
  };
  return { scopeTags, withScope };
});
vi.mock("@sentry/react", () => ({ captureException: vi.fn(), withScope }));
vi.mock("@module-federation/runtime", () => ({ registerRemotes: vi.fn(), loadRemote: vi.fn() }));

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

describe("createCaughtErrorHandler", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("reports a widget's error with its widget and remote tags and the component stack", () => {
    const tags: Record<string, string>[] = [];
    const report = vi.fn(() => void tags.push(scopeTags.current));
    render(
      <WidgetErrorBoundary widgetId="calendar" remote="planning" fallback={null} onError={() => {}}>
        <Broken />
      </WidgetErrorBoundary>,
      { onCaughtError: createCaughtErrorHandler(report) },
    );

    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(error, expect.objectContaining({ componentStack: expect.any(String) }));
    expect(tags).toEqual([{ scope: "widget", widget: "calendar", remote: "planning" }]);
  });

  it("names the app whose module did not load instead of the widget's own", () => {
    const tags: Record<string, string>[] = [];
    const NotLoaded = (): ReactNode => {
      throw new RemoteLoadError("community", "WaitingItems");
    };
    render(
      <WidgetErrorBoundary widgetId="waiting" remote="core" fallback={null} onError={() => {}}>
        <NotLoaded />
      </WidgetErrorBoundary>,
      { onCaughtError: createCaughtErrorHandler(() => void tags.push(scopeTags.current)) },
    );

    expect(tags).toEqual([{ scope: "widget", widget: "waiting", remote: "community" }]);
  });

  it("passes on an error caught by any other boundary without tags", () => {
    const tags: Record<string, string>[] = [];
    const report = vi.fn(() => void tags.push(scopeTags.current));
    render(
      <OtherBoundary>
        <Broken />
      </OtherBoundary>,
      { onCaughtError: createCaughtErrorHandler(report) },
    );

    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(error, expect.objectContaining({ componentStack: expect.any(String) }));
    expect(tags).toEqual([{}]);
  });
});
