import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc, type DocumentData } from "firebase/firestore";
import { useTestEnv } from "../support/testEnv";

const ME = "me";
const OTHER = "other";
const DASHBOARD = `dashboards/${ME}`;

const { as, anonymous, seed } = useTestEnv();

const widget = (id: string) => ({ id, phone: { x: 0, y: 0, w: 1, h: 2 }, desktop: { x: 0, y: 0, w: 3, h: 3 } });
const widgets = (count: number) => Array.from({ length: count }, (_, index) => widget(`widget-${index}`));
const ids = (count: number) => Array.from({ length: count }, (_, index) => `id-${index}`);
const arrangement = (overrides: DocumentData = {}) => ({ widgets: widgets(4), quickActions: ids(3), ...overrides });

describe("dashboards", () => {
  it("lets the owner read a dashboard that does not exist yet, then create, replace and delete it", async () => {
    const db = as(ME);

    await assertSucceeds(getDoc(doc(db, DASHBOARD)));
    await assertSucceeds(setDoc(doc(db, DASHBOARD), { arrangement: arrangement() }, { mergeFields: ["arrangement"] }));
    await assertSucceeds(getDoc(doc(db, DASHBOARD)));
    await assertSucceeds(
      setDoc(doc(db, DASHBOARD), { arrangement: arrangement({ widgets: [] }) }, { mergeFields: ["arrangement"] }),
    );
    await assertSucceeds(deleteDoc(doc(db, DASHBOARD)));
  });

  it("lets the owner save only the dismissed announcements, before and after the arrangement", async () => {
    const db = as(ME);

    await assertSucceeds(setDoc(doc(db, DASHBOARD), { dismissedWidgets: ["shopping"] }, { merge: true }));
    await assertSucceeds(setDoc(doc(db, DASHBOARD), { arrangement: arrangement() }, { mergeFields: ["arrangement"] }));
    await assertSucceeds(setDoc(doc(db, DASHBOARD), { dismissedWidgets: ids(2) }, { merge: true }));
  });

  it("accepts ids it does not know: an older version writes them back", async () => {
    const unknown = arrangement({ widgets: [widget("from-the-future")], quickActions: ["from-the-future"] });
    await assertSucceeds(setDoc(doc(as(ME), DASHBOARD), { arrangement: unknown, dismissedWidgets: ["from-the-future"] }));
  });

  it("denies other users and anonymous access", async () => {
    await seed({ [DASHBOARD]: { arrangement: arrangement() } });

    for (const db of [as(OTHER), anonymous()]) {
      await assertFails(getDoc(doc(db, DASHBOARD)));
      await assertFails(setDoc(doc(db, DASHBOARD), { arrangement: arrangement() }));
      await assertFails(deleteDoc(doc(db, DASHBOARD)));
    }
  });

  it.each([
    ["an unknown field", { arrangement: arrangement(), uid: ME }],
    ["an arrangement that is not a map", { arrangement: "default" }],
    ["an unknown field of the arrangement", { arrangement: arrangement({ theme: "dark" }) }],
    ["an arrangement without quick actions", { arrangement: { widgets: widgets(1) } }],
    ["widgets that are not a list", { arrangement: arrangement({ widgets: { calendar: widget("calendar") } }) }],
    ["quick actions that are not a list", { arrangement: arrangement({ quickActions: "addExpense" }) }],
    ["dismissed widgets that are not a list", { dismissedWidgets: "shopping" }],
  ])("denies %s", async (_name, data) => {
    await assertFails(setDoc(doc(as(ME), DASHBOARD), data));
  });

  it("limits the number of entries", async () => {
    const save = (data: DocumentData) => setDoc(doc(as(ME), DASHBOARD), data);
    const full = { arrangement: { widgets: widgets(50), quickActions: ids(50) }, dismissedWidgets: ids(200) };
    await assertSucceeds(save(full));

    await assertFails(save({ ...full, arrangement: { ...full.arrangement, widgets: widgets(51) } }));
    await assertFails(save({ ...full, arrangement: { ...full.arrangement, quickActions: ids(51) } }));
    await assertFails(save({ ...full, dismissedWidgets: ids(201) }));
  });
});
