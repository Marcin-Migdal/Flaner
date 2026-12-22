import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import {
  arrayRemove,
  collection,
  deleteDoc,
  deleteField,
  FieldPath,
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

const CREATOR = "creator-uid";
const PARTICIPANT = "participant-uid";
const OUTSIDER = "outsider-uid";
const EVENT_ID = "event-1";

const { as, seed } = useTestEnv();

const schedulerEvent = (overrides: Record<string, unknown> = {}) => ({
  id: EVENT_ID,
  name: "Trip",
  description: "",
  creatorId: CREATOR,
  participants: [CREATOR, PARTICIPANT],
  proposedDates: [{ start: "2026-11-01", end: "2026-11-02", color: "#fff" }],
  isFinalized: false,
  createdAt: 1,
  updatedAt: 1,
  ...overrides,
});

const eventNotification = (id: string, type: string) => ({
  id,
  type,
  senderUid: CREATOR,
  senderUsername: "Creator",
  senderAvatarUrl: "",
  eventId: EVENT_ID,
  eventName: "Trip",
  createdAt: Date.now(),
  read: false,
});

const SLOT_KEY = "2026-11-01_2026-11-02";

/** Mirrors voteSchedulerEventSlot: one field path in the voter's own entry. */
const vote = (uid: string, voter = uid, value = "yes") =>
  updateDoc(doc(as(uid), "events", EVENT_ID), new FieldPath("votes", voter, SLOT_KEY), value, "updatedAt", Date.now());

describe("events/{eventId}", () => {
  it("accepts the create batch with invitations (createSchedulerEvent)", async () => {
    const db = as(CREATOR);
    const batch = writeBatch(db);
    batch.set(doc(db, "events", EVENT_ID), schedulerEvent());
    const notifRef = doc(collection(db, `users/${PARTICIPANT}/notifications`));
    batch.set(notifRef, eventNotification(notifRef.id, "event_invitation"));

    await assertSucceeds(batch.commit());
  });

  it("blocks creating an event in someone else's name", async () => {
    await assertFails(setDoc(doc(as(OUTSIDER), "events", EVENT_ID), schedulerEvent()));
  });

  it("allows the participant query and hides the event from outsiders", async () => {
    await seed({ [`events/${EVENT_ID}`]: schedulerEvent() });

    await assertSucceeds(
      getDocs(query(collection(as(PARTICIPANT), "events"), where("participants", "array-contains", PARTICIPANT))),
    );
    await assertFails(getDoc(doc(as(OUTSIDER), "events", EVENT_ID)));
  });

  it("lets participants vote while the event is open", async () => {
    await seed({ [`events/${EVENT_ID}`]: schedulerEvent() });

    await assertSucceeds(vote(PARTICIPANT));
    await assertSucceeds(vote(CREATOR));
  });

  it("blocks participant votes after finalization and outsider votes", async () => {
    await seed({ [`events/${EVENT_ID}`]: schedulerEvent({ isFinalized: true, finalizedSlotKey: SLOT_KEY }) });
    await assertFails(vote(PARTICIPANT));
    await assertFails(vote(CREATOR));

    await seed({ [`events/${EVENT_ID}`]: schedulerEvent() });
    await assertFails(vote(OUTSIDER));
  });

  it("lets the creator edit, finalize and reopen the event", async () => {
    await seed({ [`events/${EVENT_ID}`]: schedulerEvent() });
    const db = as(CREATOR);

    await assertSucceeds(updateDoc(doc(db, "events", EVENT_ID), { name: "Trip 2", updatedAt: Date.now() }));
    await assertSucceeds(
      updateDoc(doc(db, "events", EVENT_ID), { isFinalized: true, finalizedSlotKey: SLOT_KEY, updatedAt: Date.now() }),
    );

    const batch = writeBatch(db);
    batch.update(doc(db, "events", EVENT_ID), {
      isFinalized: false,
      finalizedSlotKey: deleteField(),
      updatedAt: Date.now(),
    });
    const notifRef = doc(collection(db, `users/${PARTICIPANT}/notifications`));
    batch.set(notifRef, eventNotification(notifRef.id, "event_reopened"));
    await assertSucceeds(batch.commit());
  });

  it("lets the creator only rename a finalized event or reopen it dropping past slots and their votes (I5)", async () => {
    const pastSlot = { start: "2020-01-01", end: "2020-01-02", color: "blue" };
    const slot = { start: "2026-11-01", end: "2026-11-02", color: "blue" };
    const finalized = schedulerEvent({
      proposedDates: [pastSlot, slot],
      votes: { [PARTICIPANT]: { "2020-01-01_2020-01-02": "yes", [SLOT_KEY]: "no" } },
      isFinalized: true,
      finalizedSlotKey: SLOT_KEY,
    });
    await seed({ [`events/${EVENT_ID}`]: finalized });
    const ref = doc(as(CREATOR), "events", EVENT_ID);

    // updateSchedulerEvent on a finalized event
    await assertSucceeds(updateDoc(ref, { name: "Trip 2", description: "New", updatedAt: Date.now() }));
    await assertFails(updateDoc(ref, { proposedDates: [pastSlot], updatedAt: Date.now() }));
    await assertFails(updateDoc(ref, { participants: [CREATOR], updatedAt: Date.now() }));
    await assertFails(updateDoc(ref, { endDate: "2026-12-01", updatedAt: Date.now() }));
    await assertFails(updateDoc(ref, { finalizedSlotKey: "2020-01-01_2020-01-02", updatedAt: Date.now() }));
    // Reopen cannot sneak in a new slot
    await assertFails(
      updateDoc(ref, { isFinalized: false, proposedDates: [slot, { ...slot, start: "2026-12-24" }], updatedAt: Date.now() }),
    );

    // unfinalizeSchedulerEvent: drops the past slot and only its votes
    await assertSucceeds(
      updateDoc(ref, {
        isFinalized: false,
        finalizedSlotKey: deleteField(),
        proposedDates: [slot],
        [`votes.${PARTICIPANT}.2020-01-01_2020-01-02`]: deleteField(),
        updatedAt: Date.now(),
      }),
    );
  });

  describe("leaving (I6)", () => {
    const votes = { [CREATOR]: { [SLOT_KEY]: "yes" }, [PARTICIPANT]: { [SLOT_KEY]: "no" } };
    /** Mirrors leaveSchedulerEvent's event update. */
    const leave = (actor: string, leaver = actor, extra: Record<string, unknown> = {}) =>
      updateDoc(doc(as(actor), "events", EVENT_ID), {
        participants: arrayRemove(leaver),
        [`votes.${leaver}`]: deleteField(),
        updatedAt: Date.now(),
        ...extra,
      });

    it.each([
      ["open", {}],
      ["finalized", { isFinalized: true, finalizedSlotKey: SLOT_KEY }],
    ])("lets a participant leave an %s event with their votes and unread notification", async (_state, overrides) => {
      const inbox = `users/${PARTICIPANT}/notifications`;
      await seed({
        [`events/${EVENT_ID}`]: schedulerEvent({ votes, ...overrides }),
        [`${inbox}/event_invitation_${EVENT_ID}`]: eventNotification(`event_invitation_${EVENT_ID}`, "event_invitation"),
      });
      const db = as(PARTICIPANT);

      const batch = writeBatch(db);
      batch.update(doc(db, "events", EVENT_ID), {
        participants: arrayRemove(PARTICIPANT),
        [`votes.${PARTICIPANT}`]: deleteField(),
        updatedAt: Date.now(),
      });
      batch.delete(doc(db, inbox, `event_invitation_${EVENT_ID}`));
      await assertSucceeds(batch.commit());
      await assertFails(getDoc(doc(db, "events", EVENT_ID)));
    });

    it("lets a participant who has not voted leave, also when nobody has", async () => {
      await seed({ [`events/${EVENT_ID}`]: schedulerEvent() });
      await assertSucceeds(leave(PARTICIPANT));
    });

    it("blocks the creator from leaving and anyone from removing someone else", async () => {
      const finalized = { isFinalized: true, finalizedSlotKey: SLOT_KEY };
      await seed({ [`events/${EVENT_ID}`]: schedulerEvent({ votes, participants: [CREATOR, PARTICIPANT, "third-uid"], ...finalized }) });

      await assertFails(leave(CREATOR));
      await assertFails(leave(PARTICIPANT, "third-uid"));
      await assertFails(leave(PARTICIPANT, CREATOR));
      await assertFails(leave(OUTSIDER, PARTICIPANT));
      // Themselves and someone else at once
      await assertFails(leave(PARTICIPANT, PARTICIPANT, { participants: [CREATOR] }));
    });

    it("blocks the creator from leaving an open event", async () => {
      await seed({ [`events/${EVENT_ID}`]: schedulerEvent({ votes }) });
      await assertFails(leave(CREATOR));
    });

    it("blocks changing anything else while leaving", async () => {
      await seed({ [`events/${EVENT_ID}`]: schedulerEvent({ votes }) });

      await assertFails(leave(PARTICIPANT, PARTICIPANT, { name: "Renamed" }));
      await assertFails(leave(PARTICIPANT, PARTICIPANT, { proposedDates: [] }));
      await assertFails(leave(PARTICIPANT, PARTICIPANT, { [`votes.${CREATOR}`]: deleteField() }));
      await assertFails(leave(PARTICIPANT, PARTICIPANT, { participants: [CREATOR, OUTSIDER] }));
      // Their votes must go with them
      await assertFails(
        updateDoc(doc(as(PARTICIPANT), "events", EVENT_ID), { participants: arrayRemove(PARTICIPANT), updatedAt: Date.now() }),
      );
    });
  });

  it("lets only the creator delete the event", async () => {
    await seed({ [`events/${EVENT_ID}`]: schedulerEvent() });

    await assertFails(deleteDoc(doc(as(PARTICIPANT), "events", EVENT_ID)));
    await assertSucceeds(deleteDoc(doc(as(CREATOR), "events", EVENT_ID)));
  });

  it("accepts deleteSchedulerEvent: the event + participants' unread event notifications, read ones stay", async () => {
    const inbox = `users/${PARTICIPANT}/notifications`;
    await seed({
      [`events/${EVENT_ID}`]: schedulerEvent(),
      [`${inbox}/event_invitation_${EVENT_ID}`]: eventNotification(`event_invitation_${EVENT_ID}`, "event_invitation"),
      [`${inbox}/event_reopened_${EVENT_ID}`]: { ...eventNotification(`event_reopened_${EVENT_ID}`, "event_reopened"), read: true },
    });
    const db = as(CREATOR);

    await assertSucceeds(getDoc(doc(db, inbox, `event_invitation_${EVENT_ID}`)));
    const batch = writeBatch(db);
    batch.delete(doc(db, "events", EVENT_ID));
    batch.delete(doc(db, inbox, `event_invitation_${EVENT_ID}`));
    await assertSucceeds(batch.commit());
    await assertFails(deleteDoc(doc(db, inbox, `event_reopened_${EVENT_ID}`)));
  });

  it("blocks participants from changing anything but the slots", async () => {
    await seed({ [`events/${EVENT_ID}`]: schedulerEvent() });
    const ref = doc(as(PARTICIPANT), "events", EVENT_ID);

    await assertFails(updateDoc(ref, { creatorId: PARTICIPANT }));
    await assertFails(updateDoc(ref, { participants: [PARTICIPANT, OUTSIDER] }));
    await assertFails(updateDoc(ref, { isFinalized: true, finalizedSlotKey: SLOT_KEY }));
    await assertFails(updateDoc(ref, { name: "Renamed", updatedAt: Date.now() }));
  });

  it("blocks the creator from handing the event over and new events created as finalized", async () => {
    await seed({ [`events/${EVENT_ID}`]: schedulerEvent() });

    await assertFails(updateDoc(doc(as(CREATOR), "events", EVENT_ID), { creatorId: PARTICIPANT }));
    await assertFails(setDoc(doc(as(CREATOR), "events", "event-2"), schedulerEvent({ id: "event-2", isFinalized: true })));
  });
  it("blocks participants from changing other participants' votes or the slots", async () => {
    await seed({ [`events/${EVENT_ID}`]: schedulerEvent({ votes: { [CREATOR]: { [SLOT_KEY]: "yes" } } }) });
    const db = as(PARTICIPANT);

    await assertFails(vote(PARTICIPANT, CREATOR, "no"));
    await assertFails(updateDoc(doc(db, "events", EVENT_ID), { votes: {}, updatedAt: Date.now() }));
    await assertFails(updateDoc(doc(db, "events", EVENT_ID), { proposedDates: [], updatedAt: Date.now() }));
  });

  it("lets a new event carry only the creator's own votes", async () => {
    const db = as(CREATOR);

    await assertSucceeds(setDoc(doc(db, "events", EVENT_ID), schedulerEvent({ votes: { [CREATOR]: { [SLOT_KEY]: "yes" } } })));
    await assertFails(
      setDoc(doc(db, "events", "event-2"), schedulerEvent({ id: "event-2", votes: { [PARTICIPANT]: { [SLOT_KEY]: "no" } } })),
    );
  });
});
