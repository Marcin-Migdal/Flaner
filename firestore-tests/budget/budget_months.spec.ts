import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { useTestEnv } from "../support/testEnv";
import {
  ACCOUNT_ID,
  FRIEND,
  ME,
  MONTH,
  MONTH_ID,
  OTHER,
  budgetAccount,
  budgetInvitation,
  budgetMonth,
  bytes,
} from "./fixtures";

const ACCOUNT = `budget_accounts/${ACCOUNT_ID}`;
const MONTH_PATH = `budget_months/${MONTH_ID}`;

const { as, anonymous, seed } = useTestEnv();

describe("budget_months", () => {
  it("lets an account member add the month's first transaction in a transaction, then update and delete it", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME) });
    const db = as(ME);

    // Mirrors addBudgetTransaction: read the (missing) month, then set it
    await assertSucceeds(
      runTransaction(db, async (transaction) => {
        await transaction.get(doc(db, MONTH_PATH));
        transaction.set(doc(db, MONTH_PATH), budgetMonth(ME));
      }),
    );
    await assertSucceeds(getDoc(doc(db, MONTH_PATH)));
    await assertSucceeds(
      runTransaction(db, async (transaction) => {
        await transaction.get(doc(db, MONTH_PATH));
        transaction.set(doc(db, MONTH_PATH), budgetMonth(ME, { payload: bytes(2048) }));
      }),
    );
    await assertSucceeds(deleteDoc(doc(db, MONTH_PATH)));
  });

  it("lists the caller's months in a month range", async () => {
    await seed({
      [ACCOUNT]: budgetAccount(ME),
      [MONTH_PATH]: budgetMonth(ME),
      [`budget_months/${ACCOUNT_ID}_2026-12`]: budgetMonth(ME, { month: "2026-12" }),
      "budget_months/account-2_2026-11": budgetMonth(OTHER, { accountId: "account-2" }),
    });

    const mine = await assertSucceeds(
      getDocs(
        query(
          collection(as(ME), "budget_months"),
          where("memberIds", "array-contains", ME),
          where("month", ">=", MONTH),
          where("month", "<=", MONTH),
        ),
      ),
    );
    expect(mine.docs.map((d) => d.id)).toEqual([MONTH_ID]);
    // Reset budget lists every month of the caller, without a month range
    const all = await assertSucceeds(
      getDocs(query(collection(as(ME), "budget_months"), where("memberIds", "array-contains", ME))),
    );
    expect(all.docs).toHaveLength(2);
    // Account delete / currency lock list one account's months
    const ofAccount = await assertSucceeds(
      getDocs(
        query(
          collection(as(ME), "budget_months"),
          where("memberIds", "array-contains", ME),
          where("accountId", "==", ACCOUNT_ID),
        ),
      ),
    );
    expect(ofAccount.docs).toHaveLength(2);
    await assertFails(getDocs(query(collection(as(ME), "budget_months"), where("month", "==", MONTH))));
    await assertFails(getDocs(query(collection(as(ME), "budget_months"), where("accountId", "==", "account-2"))));
  });

  describe("accepting an invitation (M1, M2)", () => {
    const INVITATION = `budget_invitations/${ACCOUNT_ID}_${FRIEND}`;
    const ofAccount = (uid: string, accountId = ACCOUNT_ID) =>
      getDocs(query(collection(as(uid), "budget_months"), where("accountId", "==", accountId)));
    // Mirrors acceptBudgetInvitation: the account, every month (memberIds only) and the invitation in one batch
    const accept = (month: Record<string, unknown>, joinAccount = true) => {
      const db = as(FRIEND);
      const batch = writeBatch(db).update(doc(db, MONTH_PATH), month).delete(doc(db, INVITATION));
      if (joinAccount) {
        batch.update(doc(db, ACCOUNT), {
          memberIds: [ME, FRIEND],
          wrappedKeys: { [ME]: bytes(60), [FRIEND]: bytes(60) },
        });
      }
      return batch.commit();
    };

    beforeEach(() =>
      seed({
        [ACCOUNT]: budgetAccount(ME),
        [MONTH_PATH]: budgetMonth(ME),
        "budget_accounts/account-2": budgetAccount(ME),
        "budget_months/account-2_2026-11": budgetMonth(ME, { accountId: "account-2" }),
        [INVITATION]: budgetInvitation(),
      }),
    );

    it("lets a pending invitee list the account's months by accountId, nothing else", async () => {
      expect((await assertSucceeds(ofAccount(FRIEND))).docs.map((d) => d.id)).toEqual([MONTH_ID]);
      await assertFails(ofAccount(FRIEND, "account-2"));
      await assertFails(ofAccount(OTHER));
    });

    it("lets the invitee add themselves to every month in the accept batch, only to memberIds", async () => {
      await assertFails(accept({ memberIds: [ME, FRIEND] }, false));
      await assertFails(accept({ memberIds: [ME, FRIEND], payload: bytes(64) }));
      await assertSucceeds(accept({ memberIds: [ME, FRIEND] }));
      await assertSucceeds(getDoc(doc(as(FRIEND), MONTH_PATH)));
    });
  });

  describe("leaving and removal (M1, M2)", () => {
    const pair = { memberIds: [ME, FRIEND], wrappedKeys: { [ME]: bytes(60), [FRIEND]: bytes(60) } };
    // Mirrors leaveBudgetAccount / removeBudgetAccountMember: the account and every month, stripped, in one batch
    const drop = (by: string, month: Record<string, unknown>, account: Record<string, unknown> | null) => {
      const db = as(by);
      const batch = writeBatch(db).update(doc(db, MONTH_PATH), month);
      if (account) batch.update(doc(db, ACCOUNT), account);
      return batch.commit();
    };
    const without = { memberIds: [ME], [`wrappedKeys.${FRIEND}`]: deleteField() };

    beforeEach(() =>
      seed({ [ACCOUNT]: budgetAccount(ME, pair), [MONTH_PATH]: budgetMonth(ME, { memberIds: [ME, FRIEND] }) }),
    );

    it("lets a leaving Co-owner rewrite the months without themselves", async () => {
      await assertSucceeds(drop(FRIEND, { memberIds: [ME], payload: bytes(48) }, without));
      await assertFails(getDoc(doc(as(FRIEND), MONTH_PATH)));
    });

    it("lets a member leaving in a locked reset rewrite only memberIds, the payload untouched", async () => {
      await assertSucceeds(drop(FRIEND, { memberIds: [ME] }, { ...without, departedMemberIds: [FRIEND] }));
    });

    it("lets the owner rewrite the months without a removed member", async () => {
      await assertSucceeds(drop(ME, { memberIds: [ME], payload: bytes(48) }, without));
    });

    it("denies dropping a member from a month while they stay on the account, and an outsider's rewrite", async () => {
      await assertFails(drop(FRIEND, { memberIds: [ME] }, null));
      await assertFails(drop(OTHER, { memberIds: [ME] }, null));
    });

    it("denies a former member left on a stale copy rewriting it", async () => {
      await seed({ [ACCOUNT]: budgetAccount(ME) });

      await assertFails(drop(FRIEND, { memberIds: [ME], payload: bytes(48) }, null));
    });
  });

  it("denies reading a missing month of another user's account", async () => {
    await seed({ [ACCOUNT]: budgetAccount(OTHER) });

    await assertFails(getDoc(doc(as(ME), MONTH_PATH)));
    await assertSucceeds(getDoc(doc(as(OTHER), MONTH_PATH)));
  });

  it("denies non-members and anonymous access", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME), [MONTH_PATH]: budgetMonth(ME) });

    await assertFails(getDoc(doc(as(OTHER), MONTH_PATH)));
    await assertFails(getDoc(doc(anonymous(), MONTH_PATH)));
    await assertFails(setDoc(doc(as(OTHER), MONTH_PATH), budgetMonth(OTHER)));
    await assertFails(deleteDoc(doc(as(OTHER), MONTH_PATH)));
  });

  it("denies a month on another user's account, and other or extra members", async () => {
    await seed({ [ACCOUNT]: budgetAccount(OTHER) });
    const db = as(ME);

    await assertFails(setDoc(doc(db, MONTH_PATH), budgetMonth(ME)));

    await seed({ [ACCOUNT]: budgetAccount(ME) });
    await assertFails(setDoc(doc(db, MONTH_PATH), budgetMonth(ME, { memberIds: [OTHER] })));
    await assertFails(setDoc(doc(db, MONTH_PATH), budgetMonth(ME, { memberIds: [ME, OTHER] })));
  });

  it("lets each member of a shared account write its months for every member, and only so", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME, { memberIds: [ME, OTHER], wrappedKeys: { [ME]: bytes(60), [OTHER]: bytes(60) } }) });

    await assertSucceeds(setDoc(doc(as(ME), MONTH_PATH), budgetMonth(ME, { memberIds: [ME, OTHER] })));
    await assertSucceeds(setDoc(doc(as(OTHER), MONTH_PATH), budgetMonth(OTHER, { memberIds: [ME, OTHER], payload: bytes(1024) })));
    await assertSucceeds(getDoc(doc(as(OTHER), MONTH_PATH)));
    // The copy must equal the account's members, in their order
    await assertFails(setDoc(doc(as(OTHER), MONTH_PATH), budgetMonth(OTHER, { memberIds: [OTHER] })));
    await assertFails(setDoc(doc(as(OTHER), MONTH_PATH), budgetMonth(OTHER, { memberIds: [OTHER, ME] })));
    await assertFails(setDoc(doc(as(ME), MONTH_PATH), budgetMonth(ME, { memberIds: [ME, OTHER, "budget-third"] })));
  });

  it("denies a month whose id does not match its account and month", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME), "budget_accounts/account-2": budgetAccount(ME) });
    const db = as(ME);

    await assertFails(setDoc(doc(db, MONTH_PATH), budgetMonth(ME, { month: "2026-12" })));
    await assertFails(setDoc(doc(db, MONTH_PATH), budgetMonth(ME, { accountId: "account-2" })));
    await assertFails(
      setDoc(doc(db, `budget_months/${ACCOUNT_ID}_2026-13`), budgetMonth(ME, { month: "2026-13" })),
    );
  });

  it("denies an invalid envelope and an oversized payload", async () => {
    await seed({ [ACCOUNT]: budgetAccount(ME) });
    const db = as(ME);

    await assertFails(setDoc(doc(db, MONTH_PATH), budgetMonth(ME, { payee: "Biedronka" })));
    await assertFails(setDoc(doc(db, MONTH_PATH), budgetMonth(ME, { payload: "Biedronka 12,50" })));
    await assertFails(setDoc(doc(db, MONTH_PATH), budgetMonth(ME, { payload: bytes(900001) })));
    await assertSucceeds(setDoc(doc(db, MONTH_PATH), budgetMonth(ME, { payload: bytes(900000) })));
  });
});
