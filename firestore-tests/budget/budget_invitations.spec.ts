import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";
import { useTestEnv } from "../support/testEnv";
import {
  ACCOUNT_ID,
  FRIEND,
  INVITATION_PATH,
  ME,
  OTHER,
  budgetAccount,
  budgetInvitation,
  budgetPublicKey,
  bytes,
} from "./fixtures";

const CO_OWNER = "budget-co-owner";
const ACCOUNT = `budget_accounts/${ACCOUNT_ID}`;

const { as, anonymous, seed } = useTestEnv();

// The owner and a friend with a public key; `extra` adds or replaces documents (`null` leaves one out)
const seedInvitable = (extra: Record<string, Record<string, unknown> | null> = {}) => {
  const docs = {
    [ACCOUNT]: budgetAccount(ME),
    [`users/${ME}/friendships/${FRIEND}`]: { createdAt: 1 },
    [`users/${FRIEND}/friendships/${ME}`]: { createdAt: 1 },
    [`budget_public_keys/${FRIEND}`]: budgetPublicKey(),
    ...extra,
  };
  return seed(Object.fromEntries(Object.entries(docs).flatMap(([path, data]) => (data ? [[path, data]] : []))));
};

// An account shared by the owner (first) and a Co-owner
const sharedAccount = (memberIds = [ME, CO_OWNER]) =>
  budgetAccount(ME, { memberIds, wrappedKeys: Object.fromEntries(memberIds.map((uid) => [uid, bytes(60)])) });

describe("budget_invitations", () => {
  it("lets the owner invite a friend with a public key (I1)", async () => {
    await seedInvitable();

    await assertSucceeds(setDoc(doc(as(ME), INVITATION_PATH), budgetInvitation()));
  });

  it("denies inviting a non-friend (I1)", async () => {
    await seedInvitable({ [`users/${ME}/friendships/${FRIEND}`]: null });

    await assertFails(setDoc(doc(as(ME), INVITATION_PATH), budgetInvitation()));
  });

  it("denies inviting a friend without a public key (I1)", async () => {
    await seedInvitable({ [`budget_public_keys/${FRIEND}`]: null });

    await assertFails(setDoc(doc(as(ME), INVITATION_PATH), budgetInvitation()));
  });

  it("denies an invitation in another inviter's name (I1)", async () => {
    await seedInvitable();

    await assertFails(setDoc(doc(as(ME), INVITATION_PATH), budgetInvitation({ inviterId: OTHER })));
  });

  it("denies inviting by a member who is not the owner, a stranger or anonymously (I1)", async () => {
    await seedInvitable({
      [ACCOUNT]: sharedAccount(),
      [`users/${CO_OWNER}/friendships/${FRIEND}`]: { createdAt: 1 },
      [`users/${OTHER}/friendships/${FRIEND}`]: { createdAt: 1 },
    });

    await assertFails(setDoc(doc(as(CO_OWNER), INVITATION_PATH), budgetInvitation({ inviterId: CO_OWNER })));
    await assertFails(setDoc(doc(as(OTHER), INVITATION_PATH), budgetInvitation({ inviterId: OTHER })));
    await assertFails(setDoc(doc(anonymous(), INVITATION_PATH), budgetInvitation()));
  });

  it("denies inviting an existing member (I1)", async () => {
    await seedInvitable({ [ACCOUNT]: sharedAccount([ME, FRIEND]) });

    await assertFails(setDoc(doc(as(ME), INVITATION_PATH), budgetInvitation()));
  });

  it("allows inviting up to the 6th member, not beyond (I1)", async () => {
    await seedInvitable({ [ACCOUNT]: sharedAccount([ME, "m2", "m3", "m4", "m5", "m6"]) });
    await assertFails(setDoc(doc(as(ME), INVITATION_PATH), budgetInvitation()));

    await seed({ [ACCOUNT]: sharedAccount([ME, "m2", "m3", "m4", "m5"]) });
    await assertSucceeds(setDoc(doc(as(ME), INVITATION_PATH), budgetInvitation()));
  });

  it("never overwrites or updates an invitation (I1, I3)", async () => {
    await seedInvitable({ [INVITATION_PATH]: budgetInvitation() });

    await assertFails(setDoc(doc(as(ME), INVITATION_PATH), budgetInvitation({ createdAt: 2 })));
    await assertFails(updateDoc(doc(as(ME), INVITATION_PATH), { createdAt: 2 }));
    await assertFails(updateDoc(doc(as(FRIEND), INVITATION_PATH), { createdAt: 2 }));
  });

  it("denies an invalid envelope (I5)", async () => {
    await seedInvitable();
    const db = as(ME);
    const invalid = [
      budgetInvitation({ name: "readable" }),
      budgetInvitation({ wrappedAccountKey: bytes(129) }),
      budgetInvitation({ ephemeralPublicKey: bytes(64) }),
      budgetInvitation({ payload: bytes(4097) }),
      budgetInvitation({ payload: "not bytes" }),
      budgetInvitation({ createdAt: "now" }),
    ];

    for (const data of invalid) await assertFails(setDoc(doc(db, INVITATION_PATH), data));
    const { createdAt: _missing, ...withoutCreatedAt } = budgetInvitation();
    await assertFails(setDoc(doc(db, INVITATION_PATH), withoutCreatedAt));
    // The id must be `{accountId}_{inviteeId}`
    await assertFails(setDoc(doc(db, `budget_invitations/${ACCOUNT_ID}_someone`), budgetInvitation()));
    await assertFails(setDoc(doc(db, `budget_invitations/other_${FRIEND}`), budgetInvitation()));
  });

  it("lets the invitee read their own invitations and members the account's, nobody else (I2)", async () => {
    await seedInvitable({ [ACCOUNT]: sharedAccount(), [INVITATION_PATH]: budgetInvitation() });
    const byInvitee = (uid: string) => query(collection(as(uid), "budget_invitations"), where("inviteeId", "==", uid));
    const byAccount = (uid: string) =>
      query(collection(as(uid), "budget_invitations"), where("accountId", "==", ACCOUNT_ID));

    await assertSucceeds(getDocs(byInvitee(FRIEND)));
    await assertSucceeds(getDoc(doc(as(FRIEND), INVITATION_PATH)));
    await assertSucceeds(getDocs(byAccount(ME)));
    await assertSucceeds(getDocs(byAccount(CO_OWNER)));
    await assertSucceeds(getDoc(doc(as(CO_OWNER), INVITATION_PATH)));

    await assertFails(getDocs(byAccount(FRIEND)));
    await assertFails(getDocs(byAccount(OTHER)));
    await assertFails(getDoc(doc(as(OTHER), INVITATION_PATH)));
    await assertFails(getDocs(query(collection(as(OTHER), "budget_invitations"), where("inviteeId", "==", FRIEND))));
    await assertFails(getDoc(doc(anonymous(), INVITATION_PATH)));
  });

  it("lets the invitee and the account's current owner delete, nobody else (I4)", async () => {
    await seedInvitable({ [ACCOUNT]: sharedAccount(), [INVITATION_PATH]: budgetInvitation() });

    await assertFails(deleteDoc(doc(as(CO_OWNER), INVITATION_PATH)));
    await assertFails(deleteDoc(doc(as(OTHER), INVITATION_PATH)));
    await assertSucceeds(deleteDoc(doc(as(FRIEND), INVITATION_PATH)));

    await seed({ [INVITATION_PATH]: budgetInvitation() });
    await assertSucceeds(deleteDoc(doc(as(ME), INVITATION_PATH)));
  });

  it("lets a new owner cancel an invitation sent by the previous one (I4)", async () => {
    await seedInvitable({
      [ACCOUNT]: { ...sharedAccount(), ownerId: CO_OWNER },
      [INVITATION_PATH]: budgetInvitation(),
    });

    await assertFails(deleteDoc(doc(as(ME), INVITATION_PATH)));
    await assertSucceeds(deleteDoc(doc(as(CO_OWNER), INVITATION_PATH)));
  });
});
