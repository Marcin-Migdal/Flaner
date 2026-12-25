// The saved dashboard is fetched when Start first opens and kept fresh by a listener while it is open. Saving writes the
// new arrangement into the cache itself, so nothing is stale after a successful save.
export const dashboardKeys = {
  dashboard: (uid: string) => ["dashboards", uid],
};

export const dashboardInvalidation = {
  // The cache holds an arrangement, or dismissed announcements, the server did not take
  saveRejected: (uid: string) => [dashboardKeys.dashboard(uid)],
};
