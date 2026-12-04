import { sentryVitePlugin } from '@sentry/vite-plugin';

// Source maps for Sentry (#214): every app's build injects debug IDs and uploads its maps, only when
// SENTRY_AUTH_TOKEN is set (the Deploy Vercel workflow passes the GitHub secret). Local and PR builds without it
// build as before. The plugin turns on hidden source maps itself and never writes the .map files to the output,
// so none is deployed. VITE_SENTRY_RELEASE (the commit SHA, set by the workflow) is also what core reports.
export const sentryPlugins = () =>
  process.env.SENTRY_AUTH_TOKEN
    ? sentryVitePlugin({
        org: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        authToken: process.env.SENTRY_AUTH_TOKEN,
        release: { name: process.env.VITE_SENTRY_RELEASE },
        sourcemaps: { deleteSourcemapsAfterUpload: true },
        telemetry: false,
      })
    : [];
