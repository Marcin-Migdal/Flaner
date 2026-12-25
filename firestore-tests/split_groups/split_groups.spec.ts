import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryFieldFilterConstraint,
} from "firebase/firestore";
import { useTestEnv } from "../support/testEnv";

const OWNER = "owner-uid";
const PARTICIPANT = "participant-uid";
const THIRD = "third-uid";
const OUTSIDER = "outsider-uid";
const GROUP_ID = "split-1";
const GROUP = `split_groups/${GROUP_ID}`;

const { as, seed } = useTestEnv();

type Db = ReturnType<typeof as>;

const splitGroup = (overrides: Record<string, unknown> = {}) => ({
  id: GROUP_ID,
  name: "Trip",
  description: "",
  defaultCurrency: "PLN",
  lastUsedCurrency: "PLN",
  simplifyDebts: false,
  createdBy: OWNER,
  participants: [OWNER, PARTICIPANT, THIRD],
  formerParticipants: [],
  balances: {},
  pairBalances: {},
  totalSpent: {},
  expensesCount: 0,
  settlementsCount: 0,
  version: 0,
  status: "active",
  createdAt: 1,
  updatedAt: 1,
  ...overrides,
});

const expense = (id: string, createdBy: string) => ({
  id,
  groupId: GROUP_ID,
  title: "Dinner",
  amount: 1000,
  currency: "PLN",
  category: "food",
  date: "2026-10-01",
  paidBy: createdBy,
  splitType: "equally",
  splits: [
    { userId: OWNER, amount: 500 },
    { userId: PARTICIPANT, amount: 500 },
  ],
  createdBy,
  createdAt: 1,
});

const settlement = (id: string, createdBy: string, status: "pending" | "confirmed") => ({
  id,
  groupId: GROUP_ID,
  payerId: PARTICIPANT,
  receiverId: OWNER,
  amount: 500,
  currency: "PLN",
  date: "2026-10-02",
  note: "",
  status,
  createdBy,
  createdAt: 1,
});

/**
 * Mirrors the endpoints' transactions: writes the entry and updates the group doc
 * (`groupChanges` receives the current group data) in one atomic write.
 */
const writeWithGroup = (
  db: Db,
  entry: (transaction: Parameters<Parameters<typeof runTransaction>[1]>[0]) => void,
  groupChanges: (group: DocumentData) => DocumentData,
) =>
  runTransaction(db, async (transaction) => {
    const groupRef = doc(db, GROUP);
    const snap = await transaction.get(groupRef);
    const group = snap.data() ?? {};
    entry(transaction);
    transaction.update(groupRef, {
      ...groupChanges(group),
      version: (group.version ?? 0) + 1,
      updatedAt: Date.now(),
    });
  });

/** Mirrors the group-only transactions (updateSplitGroup, removeParticipantFromGroup). */
const updateGroupAs = (uid: string, data: DocumentData) => {
  const db = as(uid);
  return runTransaction(db, async (transaction) => {
    const groupRef = doc(db, GROUP);
    await transaction.get(groupRef);
    transaction.update(groupRef, data);
  });
};

// A notification about this split group at a deterministic id (path's last segment)
const splitNotification = (path: string, type: string, senderUid: string) => ({
  id: path.split("/").pop(),
  type,
  senderUid,
  senderUsername: senderUid,
  senderAvatarUrl: "",
  splitGroupId: GROUP_ID,
  splitGroupName: "Trip",
  createdAt: 1,
  read: false,
});

describe("split_groups/{groupId}", () => {
  it("accepts createSplitGroup: group + invitation notifications in one batch", async () => {
    const db = as(OWNER);
    const batch = writeBatch(db);
    batch.set(doc(db, GROUP), splitGroup());
    const notifRef = doc(collection(db, `users/${PARTICIPANT}/notifications`));
    batch.set(notifRef, {
      id: notifRef.id,
      type: "split_group_invitation",
      senderUid: OWNER,
      senderUsername: "Owner",
      senderAvatarUrl: "",
      splitGroupId: GROUP_ID,
      splitGroupName: "Trip",
      createdAt: Date.now(),
      read: false,
    });

    await assertSucceeds(batch.commit());
  });

  it("blocks creating a group with non-zero counters or for someone else", async () => {
    await assertFails(setDoc(doc(as(OWNER), GROUP), splitGroup({ expensesCount: 3 })));
    await assertFails(setDoc(doc(as(OUTSIDER), GROUP), splitGroup()));
  });

  it("allows the participant query and hides the group from outsiders", async () => {
    await seed({ [GROUP]: splitGroup() });

    await assertSucceeds(
      getDocs(query(collection(as(PARTICIPANT), "split_groups"), where("participants", "array-contains", PARTICIPANT))),
    );
    await assertFails(getDoc(doc(as(OUTSIDER), GROUP)));
  });

  it("allows asking for a single split group of one's own (getHasSplitGroup), not of someone else", async () => {
    await seed({ [GROUP]: splitGroup() });
    const anyGroupOf = (uid: string) =>
      getDocs(query(collection(as(OUTSIDER), "split_groups"), where("participants", "array-contains", uid), limit(1)));

    await assertSucceeds(anyGroupOf(OUTSIDER));
    await assertFails(anyGroupOf(PARTICIPANT));
  });

  it("lets only the owner change name, description and currency (updateSplitGroup)", async () => {
    await seed({ [GROUP]: splitGroup() });

    await assertSucceeds(
      updateGroupAs(OWNER, { name: "Trip 2", defaultCurrency: "EUR", updatedAt: Date.now() }),
    );
    await assertFails(
      updateGroupAs(PARTICIPANT, { name: "Mine", updatedAt: Date.now() }),
    );
  });

  it("lets any participant add people (addParticipantToGroup)", async () => {
    await seed({ [GROUP]: splitGroup() });
    const db = as(PARTICIPANT);

    await assertSucceeds(
      runTransaction(db, async (transaction) => {
        transaction.update(doc(db, GROUP), {
          participants: [OWNER, PARTICIPANT, THIRD, OUTSIDER],
          formerParticipants: [],
          updatedAt: Date.now(),
        });
        const notifRef = doc(collection(db, `users/${OUTSIDER}/notifications`));
        transaction.set(notifRef, {
          id: notifRef.id,
          type: "split_group_invitation",
          senderUid: PARTICIPANT,
          senderUsername: "Participant",
          senderAvatarUrl: "",
          splitGroupId: GROUP_ID,
          splitGroupName: "Trip",
          createdAt: Date.now(),
          read: false,
        });
      }),
    );
  });

  it("lets the owner remove a participant and a participant leave (removeParticipantFromGroup)", async () => {
    await seed({ [GROUP]: splitGroup() });
    await assertSucceeds(
      updateGroupAs(OWNER, {
          participants: [OWNER, PARTICIPANT],
          formerParticipants: [THIRD],
          updatedAt: Date.now(),
        }),
    );

    await seed({ [GROUP]: splitGroup() });
    await assertSucceeds(
      updateGroupAs(THIRD, {
          participants: [OWNER, PARTICIPANT],
          formerParticipants: [THIRD],
          updatedAt: Date.now(),
        }),
    );
  });

  it("lets the owner remove a participant together with their unread invitation sent by someone else", async () => {
    const notificationPath = `users/${THIRD}/notifications/split_group_invitation_${GROUP_ID}`;
    await seed({ [GROUP]: splitGroup(), [notificationPath]: splitNotification(notificationPath, "split_group_invitation", PARTICIPANT) });
    const db = as(OWNER);

    await assertSucceeds(
      runTransaction(db, async (transaction) => {
        const groupRef = doc(db, GROUP);
        await transaction.get(groupRef);
        await transaction.get(doc(db, notificationPath));
        transaction.update(groupRef, { participants: [OWNER, PARTICIPANT], formerParticipants: [THIRD], updatedAt: Date.now() });
        transaction.delete(doc(db, notificationPath));
      }),
    );
  });

  it("blocks removing other participants as a non-owner and the owner leaving", async () => {
    await seed({ [GROUP]: splitGroup() });

    await assertFails(
      updateGroupAs(PARTICIPANT, { participants: [OWNER, PARTICIPANT], updatedAt: Date.now() }),
    );
    await assertFails(
      updateGroupAs(OWNER, { participants: [PARTICIPANT, THIRD], updatedAt: Date.now() }),
    );
  });

  it("accepts the delete flow: status deleting, entries in batches, then the group (deleteSplitGroup)", async () => {
    await seed({
      [GROUP]: splitGroup({ expensesCount: 1, settlementsCount: 1 }),
      [`${GROUP}/expenses/e1`]: expense("e1", PARTICIPANT),
      [`${GROUP}/settlements/s1`]: settlement("s1", PARTICIPANT, "confirmed"),
    });
    const db = as(OWNER);

    await assertSucceeds(
      runTransaction(db, async (transaction) => {
        transaction.update(doc(db, GROUP), { status: "deleting", updatedAt: Date.now() });
      }),
    );
    const batch = writeBatch(db);
    batch.delete(doc(db, `${GROUP}/expenses`, "e1"));
    batch.delete(doc(db, `${GROUP}/settlements`, "s1"));
    await assertSucceeds(batch.commit());
    await assertSucceeds(deleteDoc(doc(db, GROUP)));
  });

  it("lets the owner remove unread invitation / pending notifications while the group is being deleted", async () => {
    const invitation = `users/${THIRD}/notifications/split_group_invitation_${GROUP_ID}`;
    const pending = `users/${PARTICIPANT}/notifications/split_settlement_pending_s1`;
    await seed({
      [GROUP]: splitGroup({ status: "deleting" }),
      [invitation]: splitNotification(invitation, "split_group_invitation", PARTICIPANT),
      [pending]: splitNotification(pending, "split_settlement_pending", THIRD),
    });
    const db = as(OWNER);

    const batch = writeBatch(db);
    batch.delete(doc(db, invitation));
    batch.delete(doc(db, pending));
    await assertSucceeds(batch.commit());
  });

  it("blocks deleting an active group and deleting by a participant", async () => {
    await seed({ [GROUP]: splitGroup() });
    await assertFails(deleteDoc(doc(as(OWNER), GROUP)));

    await seed({ [GROUP]: splitGroup({ status: "deleting" }) });
    await assertFails(deleteDoc(doc(as(PARTICIPANT), GROUP)));
  });

  it("blocks status 'deleting' while the group is not settled", async () => {
    await seed({ [GROUP]: splitGroup({ pairBalances: { PLN: { [`${OWNER}__${PARTICIPANT}`]: 500 } } }) });
    await assertFails(updateGroupAs(OWNER, { status: "deleting", updatedAt: Date.now() }));

    // Simplified debts: settled when net balances are empty, even if pairwise entries remain
    await seed({
      [GROUP]: splitGroup({
        simplifyDebts: true,
        balances: { PLN: { [OWNER]: 500, [PARTICIPANT]: -500 } },
        pairBalances: { PLN: { [`${OWNER}__${PARTICIPANT}`]: 500 } },
      }),
    });
    await assertFails(updateGroupAs(OWNER, { status: "deleting", updatedAt: Date.now() }));

    await seed({
      [GROUP]: splitGroup({ simplifyDebts: true, pairBalances: { PLN: { [`${OWNER}__${PARTICIPANT}`]: 500 } } }),
    });
    await assertSucceeds(updateGroupAs(OWNER, { status: "deleting", updatedAt: Date.now() }));
  });

  it("lets any participant toggle simplifyDebts (Balances tab)", async () => {
    await seed({ [GROUP]: splitGroup() });

    await assertSucceeds(updateGroupAs(PARTICIPANT, { simplifyDebts: true, updatedAt: Date.now() }));
  });
});

describe("split_groups/{groupId}/expenses/{expenseId}", () => {
  beforeEach(async () => {
    await seed({ [GROUP]: splitGroup() });
  });

  it("accepts createExpense, updateExpense and deleteExpense transactions", async () => {
    const db = as(PARTICIPANT);
    const ref = doc(db, `${GROUP}/expenses`, "e1");

    await assertSucceeds(
      writeWithGroup(
        db,
        (transaction) => transaction.set(ref, expense("e1", PARTICIPANT)),
        (group) => ({ expensesCount: group.expensesCount + 1, totalSpent: { PLN: 1000 }, lastUsedCurrency: "PLN" }),
      ),
    );
    await assertSucceeds(
      writeWithGroup(
        db,
        (transaction) => transaction.set(ref, { ...expense("e1", PARTICIPANT), title: "Lunch", updatedAt: Date.now() }),
        () => ({ totalSpent: { PLN: 1000 } }),
      ),
    );
    await assertSucceeds(
      writeWithGroup(
        db,
        (transaction) => transaction.delete(ref),
        (group) => ({ expensesCount: group.expensesCount - 1, totalSpent: {} }),
      ),
    );
  });

  it("allows listing expenses to participants only", async () => {
    await assertSucceeds(getDocs(collection(as(PARTICIPANT), `${GROUP}/expenses`)));
    await assertFails(getDocs(collection(as(OUTSIDER), `${GROUP}/expenses`)));
  });

  it("blocks entries written without the group update or in someone else's name", async () => {
    const db = as(PARTICIPANT);

    await assertFails(setDoc(doc(db, `${GROUP}/expenses`, "e1"), expense("e1", PARTICIPANT)));
    await assertFails(
      writeWithGroup(
        db,
        (transaction) => transaction.set(doc(db, `${GROUP}/expenses`, "e1"), expense("e1", OWNER)),
        (group) => ({ expensesCount: group.expensesCount + 1 }),
      ),
    );
  });

  it("blocks outsiders", async () => {
    const db = as(OUTSIDER);

    await assertFails(
      writeWithGroup(
        db,
        (transaction) => transaction.set(doc(db, `${GROUP}/expenses`, "e1"), expense("e1", OUTSIDER)),
        (group) => ({ expensesCount: group.expensesCount + 1 }),
      ),
    );
  });

  it("lets another participant convert the currency but not edit or delete the expense", async () => {
    await seed({ [GROUP]: splitGroup({ expensesCount: 1 }), [`${GROUP}/expenses/e1`]: expense("e1", PARTICIPANT) });
    const db = as(THIRD);
    const ref = doc(db, `${GROUP}/expenses`, "e1");

    await assertSucceeds(
      writeWithGroup(
        db,
        (transaction) =>
          transaction.set(ref, {
            ...expense("e1", PARTICIPANT),
            currency: "EUR",
            amount: 234,
            splits: [
              { userId: OWNER, amount: 117 },
              { userId: PARTICIPANT, amount: 117 },
            ],
            conversion: {
              originalCurrency: "PLN",
              originalAmount: 1000,
              originalSplits: expense("e1", PARTICIPANT).splits,
              rate: 0.234,
              rateDate: "2026-10-01",
              convertedAt: Date.now(),
            },
          }),
        () => ({ totalSpent: { EUR: 234 } }),
      ),
    );
    await assertFails(
      writeWithGroup(
        db,
        (transaction) => transaction.set(ref, { ...expense("e1", PARTICIPANT), title: "Mine now", updatedAt: Date.now() }),
        () => ({}),
      ),
    );
    await assertFails(
      writeWithGroup(
        db,
        (transaction) => transaction.delete(ref),
        (group) => ({ expensesCount: group.expensesCount - 1 }),
      ),
    );
  });
});

describe("split_groups/{groupId}/settlements/{settlementId}", () => {
  beforeEach(async () => {
    await seed({ [GROUP]: splitGroup() });
  });

  it("accepts a confirmed settlement recorded by the receiver (createSettlement)", async () => {
    const db = as(OWNER);

    await assertSucceeds(
      writeWithGroup(
        db,
        (transaction) => transaction.set(doc(db, `${GROUP}/settlements`, "s1"), settlement("s1", OWNER, "confirmed")),
        (group) => ({ settlementsCount: group.settlementsCount + 1 }),
      ),
    );
  });

  it("blocks a confirmed settlement recorded by the payer or a third participant", async () => {
    for (const uid of [PARTICIPANT, THIRD]) {
      const db = as(uid);
      await assertFails(
        writeWithGroup(
          db,
          (transaction) => transaction.set(doc(db, `${GROUP}/settlements`, "s1"), settlement("s1", uid, "confirmed")),
          (group) => ({ settlementsCount: group.settlementsCount + 1 }),
        ),
      );
    }
  });

  it("accepts a pending settlement recorded by a third participant", async () => {
    const db = as(THIRD);

    await assertSucceeds(
      writeWithGroup(
        db,
        (transaction) => transaction.set(doc(db, `${GROUP}/settlements`, "s1"), settlement("s1", THIRD, "pending")),
        (group) => ({ settlementsCount: group.settlementsCount + 1 }),
      ),
    );
  });

  it("accepts a pending settlement with notification, then the receiver's confirmation", async () => {
    const payerDb = as(PARTICIPANT);
    await assertSucceeds(
      writeWithGroup(
        payerDb,
        (transaction) => {
          transaction.set(doc(payerDb, `${GROUP}/settlements`, "s1"), settlement("s1", PARTICIPANT, "pending"));
          const notifRef = doc(collection(payerDb, `users/${OWNER}/notifications`));
          transaction.set(notifRef, {
            id: notifRef.id,
            type: "split_settlement_pending",
            senderUid: PARTICIPANT,
            senderUsername: "Participant",
            senderAvatarUrl: "",
            splitGroupId: GROUP_ID,
            splitGroupName: "Trip",
            createdAt: Date.now(),
            read: false,
          });
        },
        (group) => ({ settlementsCount: group.settlementsCount + 1 }),
      ),
    );

    const receiverDb = as(OWNER);
    await assertSucceeds(
      writeWithGroup(
        receiverDb,
        (transaction) =>
          transaction.set(doc(receiverDb, `${GROUP}/settlements`, "s1"), settlement("s1", PARTICIPANT, "confirmed")),
        () => ({}),
      ),
    );
  });

  it("accepts deleteSettlement of a pending one by the payer, with the receiver's unread notification", async () => {
    const pending = `users/${OWNER}/notifications/split_settlement_pending_s1`;
    await seed({
      [GROUP]: splitGroup({ settlementsCount: 1 }),
      [`${GROUP}/settlements/s1`]: settlement("s1", PARTICIPANT, "pending"),
      [pending]: splitNotification(pending, "split_settlement_pending", PARTICIPANT),
    });
    const db = as(PARTICIPANT);

    await assertSucceeds(
      runTransaction(db, async (transaction) => {
        const groupRef = doc(db, GROUP);
        const group = (await transaction.get(groupRef)).data() ?? {};
        await transaction.get(doc(db, pending));
        transaction.delete(doc(db, `${GROUP}/settlements`, "s1"));
        transaction.delete(doc(db, pending));
        transaction.update(groupRef, { settlementsCount: group.settlementsCount - 1, version: (group.version ?? 0) + 1, updatedAt: Date.now() });
      }),
    );
  });

  it("accepts deleteSettlement", async () => {
    await seed({
      [GROUP]: splitGroup({ settlementsCount: 1 }),
      [`${GROUP}/settlements/s1`]: settlement("s1", PARTICIPANT, "confirmed"),
    });
    const db = as(OWNER);

    await assertSucceeds(
      writeWithGroup(
        db,
        (transaction) => transaction.delete(doc(db, `${GROUP}/settlements`, "s1")),
        (group) => ({ settlementsCount: group.settlementsCount - 1 }),
      ),
    );
  });

  it("blocks settlements written without the group update", async () => {
    await assertFails(
      setDoc(doc(as(PARTICIPANT), `${GROUP}/settlements`, "s1"), settlement("s1", PARTICIPANT, "confirmed")),
    );
  });

  it("blocks confirmation by anyone but the receiver", async () => {
    await seed({
      [GROUP]: splitGroup({ settlementsCount: 1 }),
      [`${GROUP}/settlements/s1`]: settlement("s1", PARTICIPANT, "pending"),
    });

    for (const uid of [PARTICIPANT, THIRD]) {
      const db = as(uid);
      await assertFails(
        writeWithGroup(
          db,
          (transaction) =>
            transaction.set(doc(db, `${GROUP}/settlements`, "s1"), settlement("s1", PARTICIPANT, "confirmed")),
          () => ({}),
        ),
      );
    }
  });

  it("blocks deletion by a third participant and allows converting the currency", async () => {
    await seed({
      [GROUP]: splitGroup({ settlementsCount: 1 }),
      [`${GROUP}/settlements/s1`]: settlement("s1", PARTICIPANT, "confirmed"),
    });
    const db = as(THIRD);
    const ref = doc(db, `${GROUP}/settlements`, "s1");

    await assertFails(
      writeWithGroup(
        db,
        (transaction) => transaction.delete(ref),
        (group) => ({ settlementsCount: group.settlementsCount - 1 }),
      ),
    );
    await assertSucceeds(
      writeWithGroup(
        db,
        (transaction) =>
          transaction.set(ref, {
            ...settlement("s1", PARTICIPANT, "confirmed"),
            currency: "EUR",
            amount: 117,
            conversion: { originalCurrency: "PLN", originalAmount: 500, rate: 0.234, rateDate: "2026-10-02", convertedAt: 1 },
          }),
        () => ({}),
      ),
    );
  });

  it("lets the payer, and nobody else, query their own pending settlements in every group (Splits widget)", async () => {
    await seed({
      [`${GROUP}/settlements/s1`]: settlement("s1", PARTICIPANT, "pending"),
      [`${GROUP}/settlements/s2`]: settlement("s2", OWNER, "confirmed"),
      "split_groups/split-2": splitGroup({ id: "split-2", participants: [OWNER, PARTICIPANT] }),
      "split_groups/split-2/settlements/s3": settlement("s3", PARTICIPANT, "pending"),
    });
    const settlementsPaidBy = (uid: string, payerId: string, ...filters: QueryFieldFilterConstraint[]) =>
      getDocs(query(collectionGroup(as(uid), "settlements"), where("payerId", "==", payerId), ...filters));
    const isPending = where("status", "==", "pending");

    const own = await assertSucceeds(settlementsPaidBy(PARTICIPANT, PARTICIPANT, isPending));
    expect(own.docs.map((snap) => snap.id)).toEqual(["s1", "s3"]);

    // A stranger, another participant of the same group, and the payer asking for more than what is pending
    await assertFails(settlementsPaidBy(OUTSIDER, PARTICIPANT, isPending));
    await assertFails(settlementsPaidBy(THIRD, PARTICIPANT, isPending));
    await assertFails(settlementsPaidBy(PARTICIPANT, PARTICIPANT));
    await assertFails(getDocs(query(collectionGroup(as(PARTICIPANT), "settlements"), isPending)));
  });

  it("the receiver finds the pending settlements paid to them in every split group, and nobody else does", async () => {
    await seed({
      [GROUP]: splitGroup({ settlementsCount: 2 }),
      // PARTICIPANT pays OWNER
      [`${GROUP}/settlements/s1`]: settlement("s1", PARTICIPANT, "pending"),
      [`${GROUP}/settlements/s2`]: settlement("s2", OWNER, "confirmed"),
      "split_groups/split-2": splitGroup({ id: "split-2", settlementsCount: 1 }),
      "split_groups/split-2/settlements/s3": settlement("s3", PARTICIPANT, "pending"),
    });
    const settlementsPaidTo = (uid: string, receiverId: string, ...filters: QueryFieldFilterConstraint[]) =>
      getDocs(query(collectionGroup(as(uid), "settlements"), where("receiverId", "==", receiverId), ...filters));
    const isPending = where("status", "==", "pending");

    const received = await assertSucceeds(settlementsPaidTo(OWNER, OWNER, isPending));
    expect(received.docs.map((snap) => snap.id)).toEqual(["s1", "s3"]);

    // A stranger, another participant of the same group, and the receiver asking for more than what is pending
    await assertFails(settlementsPaidTo(OUTSIDER, OWNER, isPending));
    await assertFails(settlementsPaidTo(THIRD, OWNER, isPending));
    await assertFails(settlementsPaidTo(OWNER, OWNER));
  });
});
