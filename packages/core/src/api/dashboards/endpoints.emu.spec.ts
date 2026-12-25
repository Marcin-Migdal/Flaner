// Runs against the Firestore + Auth emulators with the real security rules: `npm run test:emulator`.
import { setupEmulator } from "@flaner/test-utils/emulator";
import { dismissWidgets, getDashboard, saveDashboardArrangement } from "./endpoints";
import type { DashboardArrangement } from "./types";

const { signInAs, seed, read } = setupEmulator();

const arrangement = (...ids: string[]): DashboardArrangement => ({
  widgets: ids.map((id, index) => ({
    id,
    phone: { x: 0, y: index * 2, w: 1, h: 2 },
    desktop: { x: 0, y: index * 3, w: 3, h: 3 },
  })),
  quickActions: ["addExpense", "notReleasedYet"],
});

describe("dashboards endpoints", () => {
  it("getDashboard tells a user who never edited from one with a saved arrangement", async () => {
    await signInAs("user-1");
    expect(await getDashboard("user-1")).toEqual({});

    await seed({ "dashboards/user-1": { dismissedWidgets: ["shopping"] } });
    expect(await getDashboard("user-1")).toEqual({ dismissedWidgets: ["shopping"] });
  });

  it("saveDashboardArrangement stores the arrangement, incl. ids this version does not know", async () => {
    await signInAs("user-1");

    await saveDashboardArrangement("user-1", arrangement("calendar", "notReleasedYet"));

    expect(await read("dashboards/user-1")).toEqual({ arrangement: arrangement("calendar", "notReleasedYet") });
    expect(await getDashboard("user-1")).toEqual({ arrangement: arrangement("calendar", "notReleasedYet") });
  });

  it("saveDashboardArrangement replaces the previous arrangement and keeps the dismissed announcements", async () => {
    await seed({ "dashboards/user-1": { arrangement: arrangement("calendar", "splits"), dismissedWidgets: ["shopping"] } });
    await signInAs("user-1");

    await saveDashboardArrangement("user-1", { widgets: [], quickActions: [] });

    expect(await read("dashboards/user-1")).toEqual({
      arrangement: { widgets: [], quickActions: [] },
      dismissedWidgets: ["shopping"],
    });
  });

  it("dismissWidgets adds the ids for a user who never edited, who stays one", async () => {
    await signInAs("user-1");

    await dismissWidgets("user-1", ["shopping", "recipes"]);

    expect(await read("dashboards/user-1")).toEqual({ dismissedWidgets: ["shopping", "recipes"] });
    expect(await getDashboard("user-1")).not.toHaveProperty("arrangement");
  });

  it("dismissWidgets leaves the arrangement and the ids dismissed on another device alone", async () => {
    await seed({ "dashboards/user-1": { arrangement: arrangement("calendar"), dismissedWidgets: ["shopping"] } });
    await signInAs("user-1");

    await dismissWidgets("user-1", ["shopping", "recipes"]);

    expect(await read("dashboards/user-1")).toEqual({
      arrangement: arrangement("calendar"),
      dismissedWidgets: ["shopping", "recipes"],
    });
  });

  it("nobody reads or saves someone else's dashboard", async () => {
    await seed({ "dashboards/user-2": { arrangement: arrangement("calendar") } });
    await signInAs("user-1");

    await expect(getDashboard("user-2")).rejects.toMatchObject({ code: "permission-denied" });
    await expect(saveDashboardArrangement("user-2", arrangement())).rejects.toMatchObject({ code: "permission-denied" });
    await expect(dismissWidgets("user-2", ["shopping"])).rejects.toMatchObject({ code: "permission-denied" });
  });
});
