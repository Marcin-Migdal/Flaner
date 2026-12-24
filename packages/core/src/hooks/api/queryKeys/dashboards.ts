// The saved dashboard is fetched when Start opens. Saving writes the new arrangement into the cache itself, so
// nothing is invalidated on success.
export const dashboardKeys = {
  dashboard: (uid: string) => ["dashboards", uid],
};
