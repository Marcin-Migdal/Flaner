// Firestore rules spec: .agents/skills/firestore-rules-manager/docs/dashboards.md (keep its Write flows / Queries in sync).
import { fb } from "@flaner/shared/firebase";
import { firestoreConverter } from "@flaner/shared/utils";
import { doc, getDoc, setDoc } from "firebase/firestore";
import type { DashboardArrangement, DashboardDoc } from "./types";

const dashboardRef = (uid: string) => doc(fb.firestore, "dashboards", uid).withConverter(firestoreConverter<DashboardDoc>());

/** The user's saved dashboard; empty when they have never edited it. */
export const getDashboard = async (uid: string): Promise<DashboardDoc> => {
  const snapshot = await getDoc(dashboardRef(uid));
  const dashboard = snapshot.data();
  // The device's cache alone does not prove that the user never edited
  if (!dashboard && snapshot.metadata.fromCache) throw new Error("The dashboard is not known offline");
  return dashboard ?? {};
};

/** Replaces the whole arrangement and leaves the rest of the document alone. */
export const saveDashboardArrangement = (uid: string, arrangement: DashboardArrangement): Promise<void> =>
  setDoc(dashboardRef(uid), { arrangement }, { mergeFields: ["arrangement"] });
