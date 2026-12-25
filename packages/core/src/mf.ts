import { NavigationItem } from "@flaner/shared/types";
import { loadRemote, registerRemotes } from "@module-federation/runtime";
import { startSpan, wrapUseRoutes } from "@sentry/react";
import React, { lazy, type ComponentType } from "react";
import { type RouteObject } from "react-router";
import { MFE_REGISTRY } from "./mfeRegistry";

registerRemotes(
  MFE_REGISTRY.map(({ name, url }) => ({ name, alias: name, entry: `${url}/remoteEntry.js`, type: "module" })),
);

/** A remote that could not be loaded (`remoteEntry.js` down, version skew): reported as its own error, with the remote name. */
export class RemoteLoadError extends Error {
  readonly remote: string;

  constructor(remote: string, exposeName: string, options?: ErrorOptions) {
    super(`Failed to load remote module ${remote}/${exposeName}`, options);
    this.name = "RemoteLoadError";
    this.remote = remote;
  }
}

// Timed as its own span (remoteEntry.js + the exposed module)
const loadRemoteModule = <T>(alias: string, exposeName: string) =>
  startSpan({ name: `${alias}/${exposeName}`, op: "mf.remote.load" }, async () => {
    try {
      return await loadRemote<T>(`${alias}/${exposeName}`);
    } catch (cause) {
      throw new RemoteLoadError(alias, exposeName, { cause });
    }
  });

export function lazyProvider<Props = unknown>(alias: string, exposeName: string) {
  return lazy(async () => {
    const mod = await loadRemoteModule<{ default: ComponentType<Props> }>(alias, exposeName);
    if (!mod) {
      throw new RemoteLoadError(alias, exposeName);
    }
    return { default: mod.default };
  });
}

export type RenewableProvider<Props> = {
  readonly Component: ComponentType<Props>;
  renew: () => void;
};

/**
 * `lazyProvider` that can be asked to load again. React remembers a failed lazy load for good, so a retry needs a new
 * lazy component: call `renew()` once the failure reached an error boundary, then mount `Component` anew.
 */
export function renewableProvider<Props = unknown>(alias: string, exposeName: string): RenewableProvider<Props> {
  let Component = lazyProvider<Props>(alias, exposeName);
  return {
    get Component() {
      return Component;
    },
    renew: () => {
      Component = lazyProvider<Props>(alias, exposeName);
    },
  };
}

export function lazyMfeRoutes(alias: string) {
  return async () => {
    const { useRoutes } = await import("react-router");
    const { routes } = (await loadRemoteModule<{ routes: RouteObject[] }>(alias, "routes")) ?? { routes: [] };
    // Route transactions get the remote's parameterised route names
    const useSentryRoutes = wrapUseRoutes(useRoutes);

    const Component = () => {
      const element = useSentryRoutes(routes);
      return element;
    };

    return {
      element: React.createElement(Component),
    };
  };
}

export async function loadMfeNavigation(alias: string) {
  try {
    const { loadRemote } = await import("@module-federation/runtime");
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Timeout loading navigation from ${alias}`)), 8000),
    );
    const loadPromise = loadRemote<{ navigation: NavigationItem[] }>(`${alias}/navigation`);
    const mod = await Promise.race([loadPromise, timeoutPromise]);
    return mod?.navigation || [];
  } catch (err) {
    console.warn(`Failed to load navigation from ${alias}`, err);
    return [];
  }
}
