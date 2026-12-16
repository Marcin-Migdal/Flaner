import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, runTransaction, setDoc, where, writeBatch } from "firebase/firestore";
import { useTestEnv } from "../support/testEnv";
import {
  ACCOUNT_ID,
  FRIEND,
  ME,
  OTHER,
  RECURRING_PATH,
  budgetAccount,
  budgetInvitation,
  budgetRecurring,
  bytes,
} from "./fixtures";

const ACCOUNT = `budget_accounts/${ACCOUNT_ID}`;

const { as, anonymous, seed } = useTestEnv();

describe("budget_recurring", () => {
  it("lets an account member make the first recurring transaction in a transaction, then update and delete it", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME) });
    const db = as(ME);

    // Mirrors makeBudgetTransactionRecurring: read the (missing) document, then set it
    await assertSucceeds(
      runTransaction(db, async (transaction) => {
        await transaction.get(doc(db, RECURRING_PATH));
        transaction.set(doc(db, RECURRING_PATH), budgetRecurring(ME));
      }),
    );
    await assertSucceeds(getDoc(doc(db, RECURRING_PATH)));
    await assertSucceeds(
      runTransaction(db, async (transaction) => {
        await transaction.get(doc(db, RECURRING_PATH));
        transaction.set(doc(db, RECURRING_PATH), budgetRecurring(ME, { payload: bytes(2048) }));
      }),
    );
    // Deleting the last recurring transaction deletes the document
    await assertSucceeds(
      runTransaction(db, async (transaction) => {
        await transaction.get(doc(db, RECURRING_PATH));
        transaction.delete(doc(db, RECURRING_PATH));
      }),
    );
  });

  it("lists only the caller's documents (load, reset)", async () => {
    await seed({
      [ACCOUNT]: budgetAccount(ME),
      [RECURRING_PATH]: budgetRecurring(ME),
      "budget_recurring/account-2": budgetRecurring(OTHER, { accountId: "account-2" }),
    });
    const recurring = collection(as(ME), "budget_recurring");

    const mine = await assertSucceeds(getDocs(query(recurring, where("memberIds", "array-contains", ME))));
    expect(mine.docs.map((d) => d.id)).toEqual([ACCOUNT_ID]);
    await assertFails(getDocs(query(recurring, where("accountId", "==", "account-2"))));
  });

  it("allows reading a missing document of an own account only", async () => {
    await seed({ [ACCOUNT]: budgetAccount(OTHER) });

    await assertFails(getDoc(doc(as(ME), RECURRING_PATH)));
    await assertSucceeds(getDoc(doc(as(OTHER), RECURRING_PATH)));
  });

  it("denies non-members and anonymous access", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME), [RECURRING_PATH]: budgetRecurring(ME) });

    await assertFails(getDoc(doc(anonymous(), RECURRING_PATH)));
    await assertFails(getDoc(doc(as(OTHER), RECURRING_PATH)));
    await assertFails(setDoc(doc(as(OTHER), RECURRING_PATH), budgetRecurring(OTHER)));
    await assertFails(deleteDoc(doc(as(OTHER), RECURRING_PATH)));
  });

  it("denies other or extra members and a document on another user's account", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME), "budget_accounts/account-2": budgetAccount(OTHER) });
    const db = as(ME);

    await assertFails(setDoc(doc(db, RECURRING_PATH), budgetRecurring(ME, { memberIds: [ME, OTHER] })));
    await assertFails(setDoc(doc(db, RECURRING_PATH), budgetRecurring(ME, { memberIds: [OTHER] })));
    await assertFails(setDoc(doc(db, "budget_recurring/account-2"), budgetRecurring(ME, { accountId: "account-2" })));
  });

  it("lets each member of a shared account write its document for every member, and only so", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME, { memberIds: [ME, OTHER], wrappedKeys: { [ME]: bytes(60), [OTHER]: bytes(60) } }) });

    await assertSucceeds(setDoc(doc(as(ME), RECURRING_PATH), budgetRecurring(ME, { memberIds: [ME, OTHER] })));
    await assertSucceeds(setDoc(doc(as(OTHER), RECURRING_PATH), budgetRecurring(OTHER, { memberIds: [ME, OTHER], payload: bytes(1024) })));
    await assertSucceeds(getDoc(doc(as(OTHER), RECURRING_PATH)));
    await assertFails(setDoc(doc(as(OTHER), RECURRING_PATH), budgetRecurring(OTHER, { memberIds: [OTHER] })));
    await assertFails(setDoc(doc(as(OTHER), RECURRING_PATH), budgetRecurring(OTHER, { memberIds: [OTHER, ME] })));
  });

  it("lets a pending invitee list the account's document and join it in the accept batch, only memberIds", async () => {
    const INVITATION = `budget_invitations/${ACCOUNT_ID}_${FRIEND}`;
    await seed({ [ACCOUNT]: budgetAccount(ME), [RECURRING_PATH]: budgetRecurring(ME), [INVITATION]: budgetInvitation() });
    const db = as(FRIEND);
    // Mirrors acceptBudgetInvitation: the account, the recurring document (memberIds only) and the invitation in one batch
    const accept = (recurring: Record<string, unknown>) =>
      writeBatch(db)
        .update(doc(db, ACCOUNT), { memberIds: [ME, FRIEND], wrappedKeys: { [ME]: bytes(60), [FRIEND]: bytes(60) } })
        .update(doc(db, RECURRING_PATH), recurring)
        .delete(doc(db, INVITATION))
        .commit();

    await assertSucceeds(getDocs(query(collection(db, "budget_recurring"), where("accountId", "==", ACCOUNT_ID))));
    await assertFails(getDocs(query(collection(as(OTHER), "budget_recurring"), where("accountId", "==", ACCOUNT_ID))));
    await assertFails(accept({ memberIds: [ME, FRIEND], payload: bytes(64) }));
    await assertSucceeds(accept({ memberIds: [ME, FRIEND] }));
  });

  it("lets a leaving Co-owner or the owner rewrite the document without the member, only together with the account", async () => {
    const pair = { memberIds: [ME, FRIEND], wrappedKeys: { [ME]: bytes(60), [FRIEND]: bytes(60) } };
    const reset = () => seed({ [ACCOUNT]: budgetAccount(ME, pair), [RECURRING_PATH]: budgetRecurring(ME, { memberIds: [ME, FRIEND] }) });
    // Mirrors leaveBudgetAccount / removeBudgetAccountMember: the account and the document, stripped, in one batch
    const drop = (by: string, withAccount = true) => {
      const db = as(by);
      const batch = writeBatch(db).update(doc(db, RECURRING_PATH), { memberIds: [ME], payload: bytes(48) });
      if (withAccount) batch.update(doc(db, ACCOUNT), { memberIds: [ME], [`wrappedKeys.${FRIEND}`]: deleteField() });
      return batch.commit();
    };

    await reset();
    await assertFails(drop(FRIEND, false));
    await assertSucceeds(drop(FRIEND));
    await assertFails(getDoc(doc(as(FRIEND), RECURRING_PATH)));
    await reset();
    await assertSucceeds(drop(ME));
    // A former member left on a stale copy cannot rewrite it
    await seed({ [RECURRING_PATH]: budgetRecurring(ME, { memberIds: [ME, FRIEND] }) });
    await assertFails(drop(FRIEND, false));
  });

  it("lets a member leaving in a locked reset rewrite only memberIds, the payload untouched", async () => {
    await seed({
      [ACCOUNT]: budgetAccount(ME, { memberIds: [ME, FRIEND], wrappedKeys: { [ME]: bytes(60), [FRIEND]: bytes(60) } }),
      [RECURRING_PATH]: budgetRecurring(ME, { memberIds: [ME, FRIEND] }),
    });
    const db = as(FRIEND);

    await assertSucceeds(
      writeBatch(db)
        .update(doc(db, RECURRING_PATH), { memberIds: [ME] })
        .update(doc(db, ACCOUNT), { memberIds: [ME], [`wrappedKeys.${FRIEND}`]: deleteField(), departedMemberIds: [FRIEND] })
        .commit(),
    );
  });

  it("denies an id mismatch, an invalid envelope and an oversized payload", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME), "budget_accounts/account-3": budgetAccount(ME) });
    const db = as(ME);

    await assertFails(setDoc(doc(db, "budget_recurring/account-3"), budgetRecurring(ME)));
    await assertFails(setDoc(doc(db, RECURRING_PATH), budgetRecurring(ME, { payee: "Netflix" })));
    await assertFails(setDoc(doc(db, RECURRING_PATH), budgetRecurring(ME, { payload: "Netflix 45 PLN" })));
    await assertFails(setDoc(doc(db, RECURRING_PATH), budgetRecurring(ME, { accountId: 7 })));
    await assertFails(setDoc(doc(db, RECURRING_PATH), budgetRecurring(ME, { payload: bytes(900001) })));
    await assertSucceeds(setDoc(doc(db, RECURRING_PATH), budgetRecurring(ME, { payload: bytes(900000) })));
  });
});
