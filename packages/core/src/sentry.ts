import { initSentry } from "./utils/initSentry";

// Imported first by bootstrap.tsx: Sentry must start before the router is created and before the first render.
export const sentryEnabled = initSentry();
