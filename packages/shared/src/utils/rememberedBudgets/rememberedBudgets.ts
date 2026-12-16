// "Remember this device" (ADR 0002): one IndexedDB record per user. The record itself (a non-extractable key)
// is written and read by `planning`; it lives here so sign-out (in `shared`) can forget it without importing an MFE.

const DB_NAME = "flaner-budget";
const STORE = "rememberedKeys";

const openDb = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "uid" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Runs one request on the remembered-budget store and resolves with its result once the transaction completes. */
export const withRememberedBudgetsStore = async <T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> => {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
};

/** This device forgets the user's remembered budget (Lock budget, Reset budget, sign-out). */
export const forgetRememberedBudget = async (uid: string): Promise<void> => {
  await withRememberedBudgetsStore("readwrite", (store) => store.delete(uid));
};
