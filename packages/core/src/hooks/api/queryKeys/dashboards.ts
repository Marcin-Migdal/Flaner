// The saved dashboard is fetched when Start first opens and kept fresh by a listener while it is open. Saving writes the
// new arrangement into the cache itself, so there is nothing to invalidate.
export const dashboardKeys = {
  dashboard: (uid: string) => ["dashboards", uid],
};
