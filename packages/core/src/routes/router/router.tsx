import { LoadingFallback } from "@flaner/ui-components";
import React, { Suspense } from "react";
import { wrapCreateBrowserRouter } from "@sentry/react";
import { createBrowserRouter, Navigate, Outlet, type RouteObject } from "react-router";
import { MfeRouteErrorBoundary } from "../../components/MfeRouteErrorBoundary";
import { ShellLayout } from "../../components/ShellLayout";
import { lazyMfeRoutes, lazyProvider } from "../../mf";
import { MFE_REGISTRY } from "../../mfeRegistry";
import { AuthView } from "../../pages/AuthView";
import { StartView } from "../../pages/StartView";
import { ProtectedRoute, PublicRoute } from "../guards";

// Helper to wrap component in Suspense container to show loader immediately during transition
const withSuspense = (Component: React.ComponentType) => {
  const Wrapped = () => {
    return (
      <Suspense fallback={<LoadingFallback />}>
        <Component />
      </Suspense>
    );
  };

  return <Wrapped />;
};

// A section's own address (`/planning`) lands on Start; `/<mfe>/*` mounted as the registry says
const mfeRoutes: RouteObject[] = MFE_REGISTRY.flatMap(({ name, mount, section }) => [
  ...(section ? [{ path: `/${name}`, element: <Navigate to="/" replace /> }] : []),
  mount === "routes"
    ? { path: `/${name}/*`, lazy: lazyMfeRoutes(name) }
    : { path: `/${name}/*`, element: withSuspense(lazyProvider(name, "App")) },
]);

// Sentry names route transactions after the matched route (no-op without Sentry; core/sentry.ts runs before this module)
export const router = wrapCreateBrowserRouter(createBrowserRouter)([
  // Public routes — only accessible when logged out
  {
    element: <PublicRoute />,
    children: [
      {
        path: "/login",
        element: <AuthView />,
      },
    ],
  },
  // Protected routes — only accessible when logged in
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <ShellLayout />,
        children: [
          {
            path: "/",
            element: <StartView />,
          },
          {
            element: <Outlet />,
            ErrorBoundary: MfeRouteErrorBoundary,
            children: mfeRoutes,
          },
        ],
      },
    ],
  },
  // Catch-all — redirect unknown routes to root
  {
    path: "*",
    element: <Navigate to="/" replace />,
  },
]);
