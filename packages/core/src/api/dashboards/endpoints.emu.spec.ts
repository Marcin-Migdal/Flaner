// Runs against the Firestore + Auth emulators with the real security rules: `npm run test:emulator`.
import { setupEmulator } from "@flaner/test-utils/emulator";
import { dismissWidgets, getDashboard, getDashboardFromDevice, saveDashboardArrangement, subscribeToDashboard } from "./endpoints";
import type { DashboardArrangement, DashboardDoc } from "./types";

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

  it("getDashboardFromDevice answers only with an arrangement: the device alone does not prove that the user never edited", async () => {
    await seed({ "dashboards/user-1": { arrangement: arrangement("calendar") }, "dashboards/user-3": { dismissedWidgets: ["shopping"] } });
    const openOnce = async (uid: string) => {
      await signInAs(uid);
      // The device keeps what is listened to
      return new Promise<() => void>((resolve, reject) => {
        const stop = subscribeToDashboard(uid, () => resolve(stop), reject);
      });
    };

    const stop1 = await openOnce("user-1");
    expect(await getDashboardFromDevice("user-1")).toEqual({ arrangement: arrangement("calendar") });
    stop1();
    // Known to be missing, known to have no arrangement, and never read
    const stop2 = await openOnce("user-2");
    await expect(getDashboardFromDevice("user-2")).rejects.toThrow();
    stop2();
    const stop3 = await openOnce("user-3");
    await expect(getDashboardFromDevice("user-3")).rejects.toThrow();
    stop3();
    await expect(getDashboardFromDevice("user-4")).rejects.toThrow();
  });

  it("subscribeToDashboard passes on changes from other devices, and the saved arrangement again after a rejected save", async () => {
    await signInAs("user-1");
    const shown: DashboardDoc[] = [];
    const stop = subscribeToDashboard("user-1", (dashboard) => shown.push(dashboard), (error) => expect.unreachable(error.message));
    await vi.waitFor(() => expect(shown).toEqual([{}]));

    await seed({ "dashboards/user-1": { arrangement: arrangement("calendar") } });
    await vi.waitFor(() => expect(shown.at(-1)).toEqual({ arrangement: arrangement("calendar") }));

    const tooMany = arrangement(...Array.from({ length: 51 }, (_, index) => `widget-${index}`));
    await expect(saveDashboardArrangement("user-1", tooMany)).rejects.toMatchObject({ code: "permission-denied" });
    expect(shown).toContainEqual({ arrangement: tooMany });
    await vi.waitFor(() => expect(shown.at(-1)).toEqual({ arrangement: arrangement("calendar") }));
    stop();
  });

  it("nobody reads or saves someone else's dashboard", async () => {
    await seed({ "dashboards/user-2": { arrangement: arrangement("calendar") } });
    await signInAs("user-1");

    await expect(getDashboard("user-2")).rejects.toMatchObject({ code: "permission-denied" });
    await expect(saveDashboardArrangement("user-2", arrangement())).rejects.toMatchObject({ code: "permission-denied" });
    await expect(dismissWidgets("user-2", ["shopping"])).rejects.toMatchObject({ code: "permission-denied" });
    const error = await new Promise<Error>((resolve) => subscribeToDashboard("user-2", () => expect.unreachable(), resolve));
    expect(error).toMatchObject({ code: "permission-denied" });
  });
});
