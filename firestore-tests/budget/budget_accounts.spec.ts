import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { useTestEnv } from "../support/testEnv";
import { ACCOUNT_ID, ME, OTHER, budgetAccount, bytes } from "./fixtures";

const ACCOUNT = `budget_accounts/${ACCOUNT_ID}`;

// An account as written before #277: `hidden` on the account, no `ownerId`
const legacyAccount = (uid: string) => {
  const { ownerId: _owner, ...account } = budgetAccount(uid);
  return { ...account, hidden: true };
};

// A shared account (two members): the shape later shared-accounts tickets write, seeded here
const sharedAccount = (owner: string, member: string) =>
  budgetAccount(owner, { memberIds: [owner, member], wrappedKeys: { [owner]: bytes(60), [member]: bytes(60) } });

const { as, anonymous, seed } = useTestEnv();

describe("budget_accounts", () => {
  it("lets a user create a single-member account they own and work with it", async () => {
    const db = as(ME);

    await assertSucceeds(setDoc(doc(db, ACCOUNT), budgetAccount(ME)));
    await assertSucceeds(getDoc(doc(db, ACCOUNT)));
    await assertSucceeds(setDoc(doc(db, ACCOUNT), budgetAccount(ME, { defaultCurrency: "EUR", payload: bytes(64) })));
    await assertSucceeds(deleteDoc(doc(db, ACCOUNT)));
  });

  it("lists only the caller's accounts by memberIds", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME), "budget_accounts/account-2": budgetAccount(OTHER) });

    const mine = await assertSucceeds(
      getDocs(query(collection(as(ME), "budget_accounts"), where("memberIds", "array-contains", ME))),
    );
    expect(mine.docs.map((d) => d.id)).toEqual([ACCOUNT_ID]);
    await assertFails(getDocs(collection(as(ME), "budget_accounts")));
  });

  it("denies non-members and anonymous access", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME) });

    await assertFails(getDoc(doc(as(OTHER), ACCOUNT)));
    await assertFails(getDoc(doc(anonymous(), ACCOUNT)));
    await assertFails(setDoc(doc(as(OTHER), ACCOUNT), budgetAccount(OTHER)));
    await assertFails(deleteDoc(doc(as(OTHER), ACCOUNT)));
  });

  it("creates only with me as the single member and owner", async () => {
    const db = as(ME);

    await assertFails(setDoc(doc(db, ACCOUNT), budgetAccount(ME, { memberIds: [OTHER] })));
    await assertFails(setDoc(doc(db, ACCOUNT), budgetAccount(ME, { memberIds: [ME, OTHER] })));
    await assertFails(setDoc(doc(db, ACCOUNT), sharedAccount(ME, OTHER)));
    await assertFails(setDoc(doc(db, ACCOUNT), budgetAccount(ME, { ownerId: OTHER })));
    await assertFails(setDoc(doc(db, ACCOUNT), budgetAccount(ME, { departedMemberIds: [] })));
    await assertFails(setDoc(doc(db, ACCOUNT), budgetAccount(ME, { wrappedKeys: { [OTHER]: bytes(60) } })));
    await assertFails(
      setDoc(doc(db, ACCOUNT), budgetAccount(ME, { wrappedKeys: { [ME]: bytes(60), [OTHER]: bytes(60) } })),
    );
  });

  it("denies an invalid envelope", async () => {
    const db = as(ME);

    await assertFails(setDoc(doc(db, ACCOUNT), budgetAccount(ME, { name: "mBank" })));
    await assertFails(setDoc(doc(db, ACCOUNT), budgetAccount(ME, { payload: "mBank" })));
    await assertFails(setDoc(doc(db, ACCOUNT), budgetAccount(ME, { hidden: false })));
    await assertFails(setDoc(doc(db, ACCOUNT), legacyAccount(ME)));
    await assertFails(setDoc(doc(db, ACCOUNT), budgetAccount(ME, { defaultCurrency: "zloty" })));
    await assertFails(setDoc(doc(db, ACCOUNT), budgetAccount(ME, { wrappedKeys: { [ME]: bytes(512) } })));
  });

  it("lets the owner change only the name and the currency", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME) });
    const db = as(ME);

    await assertSucceeds(updateDoc(doc(db, ACCOUNT), { payload: bytes(64), defaultCurrency: "EUR" }));
    await assertFails(updateDoc(doc(db, ACCOUNT), { createdAt: 9 }));
    await assertFails(updateDoc(doc(db, ACCOUNT), { hidden: true }));
    await assertFails(updateDoc(doc(db, ACCOUNT), { departedMemberIds: [OTHER] }));
    await assertFails(
      updateDoc(doc(db, ACCOUNT), { memberIds: [ME, OTHER], wrappedKeys: { [ME]: bytes(60), [OTHER]: bytes(60) } }),
    );
    await assertFails(updateDoc(doc(db, ACCOUNT), { wrappedKeys: { [ME]: bytes(61) } }));
  });

  it("lets a member who is not the owner read, but not update or delete", async () => {
    await seed({ [ACCOUNT]: sharedAccount(OTHER, ME) });
    const db = as(ME);

    await assertSucceeds(getDoc(doc(db, ACCOUNT)));
    await assertFails(updateDoc(doc(db, ACCOUNT), { payload: bytes(64) }));
    await assertFails(updateDoc(doc(db, ACCOUNT), { ownerId: ME }));
    await assertFails(deleteDoc(doc(db, ACCOUNT)));
    await assertSucceeds(deleteDoc(doc(as(OTHER), ACCOUNT)));
  });

  it("lets the member of an account written before #277 migrate it or delete it, nothing else", async () => {
    await seed({ [ACCOUNT]: legacyAccount(ME) });
    const db = as(ME);

    await assertFails(updateDoc(doc(db, ACCOUNT), { payload: bytes(64) }));
    await assertFails(updateDoc(doc(as(OTHER), ACCOUNT), { ownerId: OTHER }));
    await assertFails(setDoc(doc(db, ACCOUNT), budgetAccount(ME, { ownerId: OTHER })));
    await assertSucceeds(deleteDoc(doc(db, ACCOUNT)));

    await seed({ [ACCOUNT]: legacyAccount(ME) });
    // Keeping `hidden` is not a valid envelope
    await assertFails(updateDoc(doc(db, ACCOUNT), { ownerId: ME }));
    // The client's migrating write
    await assertSucceeds(updateDoc(doc(db, ACCOUNT), { ownerId: ME, hidden: deleteField() }));
    await seed({ [ACCOUNT]: legacyAccount(ME) });
    await assertSucceeds(setDoc(doc(db, ACCOUNT), budgetAccount(ME)));
  });
});
