// Firestore rules spec: .agents/skills/firestore-rules-manager/docs/dashboards.md (keep its Write flows / Queries in sync).
import { fb } from "@flaner/shared/firebase";
import { firestoreConverter } from "@flaner/shared/utils";
import { arrayUnion, doc, getDocFromCache, getDocFromServer, onSnapshot, setDoc, type FirestoreError } from "firebase/firestore";
import type { DashboardArrangement, DashboardDoc } from "./types";

const refs = {
  dashboard: (uid: string) => doc(fb.firestore, "dashboards", uid).withConverter(firestoreConverter<DashboardDoc>()),
};

/**
 * The user's saved dashboard as the server has it; empty when they have never edited it. Rejects with `unavailable`
 * when the server cannot be reached.
 */
export const getDashboard = async (uid: string): Promise<DashboardDoc> => (await getDocFromServer(refs.dashboard(uid))).data() ?? {};

/**
 * The copy saved on this device. Rejects without an arrangement in it: the device alone does not prove that the user
 * never edited.
 */
export const getDashboardFromDevice = async (uid: string): Promise<DashboardDoc> => {
  const dashboard = (await getDocFromCache(refs.dashboard(uid))).data();
  if (!dashboard?.arrangement) throw new Error("errors.fetchError");
  return dashboard;
};

/**
 * Every state of the dashboard confirmed by the server, this device's own saves on top. What only the device knows is
 * left out. After a rejected save it passes on the saved arrangement again.
 */
export const subscribeToDashboard = (uid: string, onUpdate: (dashboard: DashboardDoc) => void, onError: (error: FirestoreError) => void) =>
  onSnapshot(
    refs.dashboard(uid),
    { includeMetadataChanges: true },
    (snapshot) => {
      if (!snapshot.metadata.fromCache) onUpdate(snapshot.data() ?? {});
    },
    onError,
  );

/** Replaces the whole arrangement and leaves the rest of the document alone. */
export const saveDashboardArrangement = (uid: string, arrangement: DashboardArrangement): Promise<void> =>
  setDoc(refs.dashboard(uid), { arrangement }, { mergeFields: ["arrangement"] });

/** Hides the announcements of these widgets for good. Adds to the list, so one dismissed on another device stays. */
export const dismissWidgets = (uid: string, ids: string[]): Promise<void> =>
  setDoc(refs.dashboard(uid), { dismissedWidgets: arrayUnion(...ids) }, { merge: true });
