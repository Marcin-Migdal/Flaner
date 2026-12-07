import { forgetRememberedBudget, withRememberedBudgetsStore } from "@flaner/shared/utils";
import type { LockedBudget, UnlockedBudget } from "../../api/budget";
import { nonExtractableCopy } from "../budgetCrypto";

// "Remember this device" (ADR 0002): a non-extractable copy of the user key in IndexedDB, one record per user.
// A record whose `keyId` no longer matches the stored keys (budget reset on another device) is dropped.

/** Remembers the budget on this device. Needs a key unlocked by a secret (an extractable one). */
export const rememberBudget = async ({ uid, keyId, userKey }: UnlockedBudget): Promise<void> => {
  // A record holds the non-extractable copy of the key
  const record: UnlockedBudget = { uid, keyId, userKey: await nonExtractableCopy(userKey) };
  await withRememberedBudgetsStore("readwrite", (store) => store.put(record));
};

/** The remembered budget for these keys, or `null` (none, another `keyId`, or IndexedDB unavailable). */
export const getRememberedBudget = async (locked: LockedBudget): Promise<UnlockedBudget | null> => {
  try {
    const record = await withRememberedBudgetsStore<UnlockedBudget | undefined>("readonly", (store) => store.get(locked.uid));
    if (!record) return null;
    if (record.keyId !== locked.keyId) {
      await forgetBudget(locked.uid);
      return null;
    }
    return record;
  } catch {
    // Private browsing or blocked storage: the budget simply asks for the passphrase
    return null;
  }
};

/** This device forgets the user's budget (Lock budget, Reset budget). Sign-out calls the same helper in `shared`. */
export const forgetBudget = forgetRememberedBudget;
