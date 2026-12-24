import { onAuthStateChanged } from "firebase/auth";
import { fb } from "@flaner/shared/firebase";

/**
 * Calls `listener` with the signed-in user's id (`null`: signed out) now and on every change, also one made in another
 * tab. For code that outlives the components; a component uses `useAuth`. Returns the unsubscribe function.
 */
export const onSignedInUserChange = (listener: (uid: string | null) => void): (() => void) =>
  onAuthStateChanged(fb.auth.auth, (user) => listener(user?.uid ?? null));
