import { beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { loadRemote, registerRemotes } from "@module-federation/runtime";
import { lazyMfeRoutes, lazyProvider, loadMfeNavigation, RemoteLoadError, renewableProvider } from "./mf";

const { startSpan } = vi.hoisted(() => ({
  startSpan: vi.fn(<T,>(_options: { name: string; op: string }, callback: () => T) => callback()),
}));

vi.mock("@sentry/react", () => ({ startSpan, wrapUseRoutes: <T,>(useRoutes: T) => useRoutes }));

vi.mock("@module-federation/runtime", () => ({
  registerRemotes: vi.fn(),
  loadRemote: vi.fn(),
}));

import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";

describe("module federation utilities (mf.ts)", () => {
  beforeEach(() => {
    vi.mocked(loadRemote).mockReset();
  });

  it("calls registerRemotes on initialization", () => {
    expect(registerRemotes).toHaveBeenCalled();
  });

  describe("lazyProvider", () => {
    it("returns a React lazy component and renders it when module is loaded", async () => {
      const MockComponent = () => React.createElement("div", null, "Loaded Remote Content");
      vi.mocked(loadRemote).mockResolvedValueOnce({
        default: MockComponent,
      });

      const LazyComp = lazyProvider("settings", "App");
      expect(LazyComp).toBeDefined();

      render(
        React.createElement(
          React.Suspense,
          { fallback: React.createElement("div", null, "Loading remote...") },
          React.createElement(LazyComp)
        )
      );

      expect(await screen.findByText("Loaded Remote Content")).toBeInTheDocument();
      expect(loadRemote).toHaveBeenCalledWith("settings/App");
      expect(startSpan).toHaveBeenCalledWith({ name: "settings/App", op: "mf.remote.load" }, expect.any(Function));
    });

    it("throws error when remote module fails to load", async () => {
      vi.mocked(loadRemote).mockResolvedValueOnce(null);

      const LazyComp = lazyProvider("settings", "NonExistent");
      type LazyInternal = { _payload: { _result: () => Promise<unknown> } };
      const lazyFn = (LazyComp as unknown as LazyInternal)._payload._result;

      await expect(lazyFn()).rejects.toThrow("Failed to load remote module settings/NonExistent");
    });
  });

  describe("renewableProvider", () => {
    it("keeps one lazy component until it is renewed, and the new one loads the module again", async () => {
      vi.mocked(loadRemote).mockRejectedValueOnce(new TypeError("Failed to fetch"));
      vi.mocked(loadRemote).mockResolvedValueOnce({ default: () => React.createElement("div", null, "Loaded at last") });
      class Boundary extends React.Component<{ children: React.ReactNode }, { hasFailed: boolean }> {
        override state = { hasFailed: false };
        static getDerivedStateFromError() {
          return { hasFailed: true };
        }
        override render() {
          return this.state.hasFailed ? "Failed" : this.props.children;
        }
      }
      const draw = (Form: React.ComponentType) =>
        render(React.createElement(Boundary, null, React.createElement(React.Suspense, null, React.createElement(Form))));
      vi.spyOn(console, "error").mockImplementation(() => {});

      const provider = renewableProvider("planning", "ExpenseForm");
      const first = provider.Component;
      expect(provider.Component).toBe(first);
      draw(first);
      expect(await screen.findByText("Failed")).toBeInTheDocument();

      provider.renew();
      expect(provider.Component).not.toBe(first);
      draw(provider.Component);
      expect(await screen.findByText("Loaded at last")).toBeInTheDocument();
      expect(vi.mocked(loadRemote).mock.calls).toEqual([["planning/ExpenseForm"], ["planning/ExpenseForm"]]);
    });
  });

  describe("lazyMfeRoutes", () => {
    it("loads remote routes and creates wrapper element that renders matched route", async () => {
      vi.mocked(loadRemote).mockResolvedValueOnce({
        routes: [{ path: "test", element: React.createElement("div", null, "MFE Route Element") }],
      });

      const routeLoader = lazyMfeRoutes("community");
      const result = await routeLoader();

      expect(loadRemote).toHaveBeenCalledWith("community/routes");
      expect(result).toHaveProperty("element");
      expect(React.isValidElement(result.element)).toBe(true);

      render(
        React.createElement(
          MemoryRouter,
          { initialEntries: ["/test"] },
          result.element
        )
      );

      expect(await screen.findByText("MFE Route Element")).toBeInTheDocument();
    });
  });

  it("lazyMfeRoutes rejects with a RemoteLoadError when the remote is down", async () => {
    vi.mocked(loadRemote).mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const error = await lazyMfeRoutes("community")().catch((reason) => reason);

    expect(error).toBeInstanceOf(RemoteLoadError);
    expect(error).toMatchObject({
      name: "RemoteLoadError",
      remote: "community",
      message: "Failed to load remote module community/routes",
      cause: expect.any(TypeError),
    });
  });

  describe("loadMfeNavigation", () => {
    it("loads remote navigation items successfully", async () => {
      const mockNav = [{ path: "/planning", labelKey: "nav.planning", icon: "calendar" }];
      vi.mocked(loadRemote).mockResolvedValueOnce({
        navigation: mockNav,
      });

      const nav = await loadMfeNavigation("planning");
      expect(nav).toEqual(mockNav);
      expect(loadRemote).toHaveBeenCalledWith("planning/navigation");
    });

    it("returns empty array and logs warning if remote fails", async () => {
      const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.mocked(loadRemote).mockRejectedValueOnce(new Error("Network failed"));

      const nav = await loadMfeNavigation("shopping");
      expect(nav).toEqual([]);
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });

    it("handles timeout if remote hangs", async () => {
      vi.useFakeTimers();
      const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.mocked(loadRemote).mockReturnValueOnce(new Promise(() => {}));

      const navPromise = loadMfeNavigation("tools");
      await vi.advanceTimersByTimeAsync(8500);

      const nav = await navPromise;
      expect(nav).toEqual([]);
      expect(consoleSpy).toHaveBeenCalledWith(
        "Failed to load navigation from tools",
        expect.any(Error)
      );

      consoleSpy.mockRestore();
      vi.useRealTimers();
    });

    it("returns empty array when remote resolves to null or has no navigation", async () => {
      vi.mocked(loadRemote).mockResolvedValueOnce(null as never);
      const nav1 = await loadMfeNavigation("tools");
      expect(nav1).toEqual([]);

      vi.mocked(loadRemote).mockResolvedValueOnce({ navigation: undefined } as never);
      const nav2 = await loadMfeNavigation("tools");
      expect(nav2).toEqual([]);
    });

    it("lazyMfeRoutes falls back to empty routes array when remote returns null", async () => {
      vi.mocked(loadRemote).mockResolvedValueOnce(null as never);
      const routeLoader = lazyMfeRoutes("tools");
      const result = await routeLoader();
      expect(result).toHaveProperty("element");
    });
  });
});
