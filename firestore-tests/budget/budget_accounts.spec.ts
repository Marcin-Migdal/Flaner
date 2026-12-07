import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import {
  arrayRemove,
  arrayUnion,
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
  writeBatch,
} from "firebase/firestore";
import { useTestEnv } from "../support/testEnv";
import { ACCOUNT_ID, FRIEND, ME, OTHER, budgetAccount, budgetInvitation, bytes } from "./fixtures";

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

  it("lets the owner rename a shared account and change its currency for every member (A4)", async () => {
    await seed({ [ACCOUNT]: sharedAccount(ME, FRIEND) });

    await assertSucceeds(updateDoc(doc(as(ME), ACCOUNT), { payload: bytes(64), defaultCurrency: "EUR" }));
    await assertFails(updateDoc(doc(as(FRIEND), ACCOUNT), { payload: bytes(64) }));
    await assertFails(updateDoc(doc(as(FRIEND), ACCOUNT), { defaultCurrency: "USD" }));
  });

  describe("hand ownership over (A5)", () => {
    beforeEach(() => seed({ [ACCOUNT]: sharedAccount(ME, FRIEND) }));

    it("lets the owner make a Co-owner the owner, becoming a Co-owner", async () => {
      await assertSucceeds(updateDoc(doc(as(ME), ACCOUNT), { ownerId: FRIEND }));
      // Roles swapped: the new owner manages, the former one may leave
      await assertFails(updateDoc(doc(as(ME), ACCOUNT), { payload: bytes(64) }));
      await assertSucceeds(updateDoc(doc(as(FRIEND), ACCOUNT), { payload: bytes(64) }));
      await assertSucceeds(updateDoc(doc(as(ME), ACCOUNT), { memberIds: [FRIEND], [`wrappedKeys.${ME}`]: deleteField() }));
    });

    it("denies a handover to a non-member, by a Co-owner, or with another change", async () => {
      await assertFails(updateDoc(doc(as(ME), ACCOUNT), { ownerId: OTHER }));
      await assertFails(updateDoc(doc(as(FRIEND), ACCOUNT), { ownerId: FRIEND }));
      await assertFails(updateDoc(doc(as(ME), ACCOUNT), { ownerId: FRIEND, payload: bytes(64) }));
      await assertFails(updateDoc(doc(as(ME), ACCOUNT), { ownerId: FRIEND, memberIds: [FRIEND, ME] }));
    });
  });

  describe("leave (A7) and remove (A4)", () => {
    const THIRD = "budget-third";
    const three = [ME, FRIEND, THIRD];
    const household = () =>
      budgetAccount(ME, { memberIds: three, wrappedKeys: Object.fromEntries(three.map((uid) => [uid, bytes(60)])) });
    // Mirrors leaveBudgetAccount / removeBudgetAccountMember: drop the uid and its wrapped key
    const drop = (by: string, uid: string, extra: Record<string, unknown> = {}) =>
      updateDoc(doc(as(by), ACCOUNT), {
        memberIds: three.filter((memberId) => memberId !== uid),
        [`wrappedKeys.${uid}`]: deleteField(),
        ...extra,
      });

    beforeEach(() => seed({ [ACCOUNT]: household() }));

    it("lets a Co-owner leave with their wrapped key, and read nothing afterwards", async () => {
      await assertSucceeds(drop(FRIEND, FRIEND));
      await assertFails(getDoc(doc(as(FRIEND), ACCOUNT)));
    });

    it("denies a leave that keeps the key, takes something else along, or by the owner", async () => {
      await assertFails(updateDoc(doc(as(FRIEND), ACCOUNT), { memberIds: [ME, THIRD] }));
      await assertFails(drop(FRIEND, FRIEND, { payload: bytes(64) }));
      await assertFails(drop(FRIEND, FRIEND, { [`wrappedKeys.${THIRD}`]: bytes(61) }));
      await assertFails(drop(FRIEND, FRIEND, { memberIds: [THIRD, ME] }));
      await assertFails(drop(FRIEND, FRIEND, { ownerId: THIRD }));
      await assertFails(drop(ME, ME));
    });

    it("lets the owner leave only by handing the account to the earliest-joined Co-owner (reset)", async () => {
      await assertFails(drop(ME, ME, { ownerId: THIRD }));
      await assertFails(drop(ME, ME, { ownerId: FRIEND, payload: bytes(64) }));
      await assertFails(drop(ME, ME, { ownerId: FRIEND, memberIds: [THIRD, FRIEND] }));

      await assertSucceeds(drop(ME, ME, { ownerId: FRIEND }));
      await assertFails(getDoc(doc(as(ME), ACCOUNT)));
      await assertSucceeds(updateDoc(doc(as(FRIEND), ACCOUNT), { payload: bytes(64) }));
    });

    it("lets a member leaving in a locked reset mark only themselves departed (A7)", async () => {
      await assertFails(drop(FRIEND, FRIEND, { departedMemberIds: [THIRD] }));
      await assertFails(drop(FRIEND, FRIEND, { departedMemberIds: [FRIEND, THIRD] }));
      await assertFails(drop(ME, THIRD, { departedMemberIds: [THIRD] }));

      await assertSucceeds(drop(FRIEND, FRIEND, { departedMemberIds: arrayUnion(FRIEND) }));
      // The owner's locked reset keeps the marker already there and hands the account over
      const afterFriend = { memberIds: [THIRD], [`wrappedKeys.${ME}`]: deleteField(), ownerId: THIRD };
      await assertFails(updateDoc(doc(as(ME), ACCOUNT), { ...afterFriend, departedMemberIds: [ME] }));
      await assertSucceeds(updateDoc(doc(as(ME), ACCOUNT), { ...afterFriend, departedMemberIds: arrayUnion(ME) }));
      expect((await getDoc(doc(as(THIRD), ACCOUNT))).data()).toMatchObject({ departedMemberIds: [FRIEND, ME] });
    });

    it("lets the owner remove one Co-owner with their key", async () => {
      await assertSucceeds(drop(ME, THIRD));
      await assertFails(getDoc(doc(as(THIRD), ACCOUNT)));
      // The last Co-owner removed: an ordinary account again
      await assertSucceeds(updateDoc(doc(as(ME), ACCOUNT), { memberIds: [ME], [`wrappedKeys.${FRIEND}`]: deleteField() }));
    });

    it("denies removing two members, keeping the key, another change along, or by a Co-owner", async () => {
      await assertFails(
        updateDoc(doc(as(ME), ACCOUNT), {
          memberIds: [ME],
          [`wrappedKeys.${FRIEND}`]: deleteField(),
          [`wrappedKeys.${THIRD}`]: deleteField(),
        }),
      );
      await assertFails(updateDoc(doc(as(ME), ACCOUNT), { memberIds: [ME, THIRD] }));
      await assertFails(drop(ME, FRIEND, { payload: bytes(64) }));
      await assertFails(drop(ME, FRIEND, { memberIds: [THIRD, ME] }));
      await assertFails(drop(THIRD, FRIEND));
    });
  });

  describe("clear departed members (A8)", () => {
    const GONE = "budget-gone";
    beforeEach(() =>
      seed({ [ACCOUNT]: { ...sharedAccount(ME, FRIEND), departedMemberIds: [GONE, OTHER] } }),
    );

    it("lets any member drop departed uids or the whole marker", async () => {
      await assertSucceeds(updateDoc(doc(as(FRIEND), ACCOUNT), { departedMemberIds: arrayRemove(GONE) }));
      await assertSucceeds(updateDoc(doc(as(ME), ACCOUNT), { departedMemberIds: deleteField() }));
    });

    it("denies adding a uid, another change along, or a non-member clearing it", async () => {
      await assertFails(updateDoc(doc(as(FRIEND), ACCOUNT), { departedMemberIds: [GONE, OTHER, ME] }));
      await assertFails(updateDoc(doc(as(FRIEND), ACCOUNT), { departedMemberIds: [FRIEND] }));
      await assertFails(updateDoc(doc(as(FRIEND), ACCOUNT), { departedMemberIds: deleteField(), payload: bytes(64) }));
      await assertFails(updateDoc(doc(as(OTHER), ACCOUNT), { departedMemberIds: deleteField() }));
    });
  });

  describe("accept an invitation (A6)", () => {
    const invitation = `budget_invitations/${ACCOUNT_ID}_${FRIEND}`;
    // Mirrors acceptBudgetInvitation: join the account and delete the invitation in one batch
    const accept = (account: Record<string, unknown>, deleteInvitation = true) => {
      const db = as(FRIEND);
      const batch = writeBatch(db).update(doc(db, ACCOUNT), account);
      if (deleteInvitation) batch.delete(doc(db, invitation));
      return batch.commit();
    };
    const joined = (memberIds = [ME]) => ({
      memberIds: [...memberIds, FRIEND],
      wrappedKeys: Object.fromEntries([...memberIds, FRIEND].map((uid) => [uid, bytes(60)])),
    });

    it("lets the invitee append themselves with their own wrapped key while deleting the invitation", async () => {
      await seed({ [ACCOUNT]: budgetAccount(ME), [invitation]: budgetInvitation() });

      await assertSucceeds(accept(joined()));
      await assertSucceeds(getDoc(doc(as(FRIEND), ACCOUNT)));
    });

    it("denies joining without an invitation or without deleting it", async () => {
      await seed({ [ACCOUNT]: budgetAccount(ME) });
      await assertFails(accept(joined(), false));

      await seed({ [invitation]: budgetInvitation() });
      await assertFails(accept(joined(), false));
    });

    it("denies any other change in the accept write", async () => {
      await seed({ [ACCOUNT]: budgetAccount(ME), [invitation]: budgetInvitation() });

      await assertFails(accept({ ...joined(), payload: bytes(64) }));
      await assertFails(accept({ ...joined(), ownerId: FRIEND }));
      // Not appended at the end
      await assertFails(accept({ ...joined(), memberIds: [FRIEND, ME] }));
      // Another member's wrapped key replaced
      await assertFails(accept({ ...joined(), wrappedKeys: { [ME]: bytes(61), [FRIEND]: bytes(60) } }));
      // Someone else added too
      await assertFails(accept(joined([ME, OTHER])));
    });

    it("denies a seventh member", async () => {
      const six = [ME, "m2", "m3", "m4", "m5", "m6"];
      await seed({
        [ACCOUNT]: budgetAccount(ME, { memberIds: six, wrappedKeys: Object.fromEntries(six.map((uid) => [uid, bytes(60)])) }),
        [invitation]: budgetInvitation(),
      });

      await assertFails(accept(joined(six)));
    });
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
