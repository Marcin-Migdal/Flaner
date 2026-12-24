// Runs against the Firestore + Auth emulators: `npm run test:emulator`.
import { signOut } from "firebase/auth";
import { fb } from "@flaner/shared/firebase";
import { setupEmulator } from "@flaner/test-utils/emulator";
import { onSignedInUserChange } from "./endpoints";

const { signInAs } = setupEmulator();

describe("onSignedInUserChange", () => {
  it("reports the current user, a sign-out and another user, until unsubscribed", async () => {
    await signInAs("alice");
    const seen: (string | null)[] = [];
    const unsubscribe = onSignedInUserChange((uid) => seen.push(uid));
    await vi.waitFor(() => expect(seen).toEqual(["alice"]));

    await signOut(fb.auth.auth);
    await signInAs("bob");
    await vi.waitFor(() => expect(seen).toEqual(["alice", null, "bob"]));

    unsubscribe();
    await signOut(fb.auth.auth);
    expect(seen).toEqual(["alice", null, "bob"]);
  });
});
