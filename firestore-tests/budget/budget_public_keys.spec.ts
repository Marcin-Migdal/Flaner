import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { Bytes, deleteDoc, doc, getDoc, setDoc } from "firebase/firestore";
import { useTestEnv } from "../support/testEnv";
import { ME, OTHER, budgetPublicKey, bytes } from "./fixtures";

const PUBLIC_KEY = `budget_public_keys/${ME}`;
const FRIEND = "budget-friend";

const { as, anonymous, seed } = useTestEnv();

describe("budget_public_keys", () => {
  it("lets the user and their friends read the public key, nobody else (PK1)", async () => {
    await seed({
      [PUBLIC_KEY]: budgetPublicKey(),
      [`users/${ME}/friendships/${FRIEND}`]: { createdAt: 1 },
      [`users/${FRIEND}/friendships/${ME}`]: { createdAt: 1 },
    });

    await assertSucceeds(getDoc(doc(as(ME), PUBLIC_KEY)));
    await assertSucceeds(getDoc(doc(as(FRIEND), PUBLIC_KEY)));
    await assertFails(getDoc(doc(as(OTHER), PUBLIC_KEY)));
    await assertFails(getDoc(doc(anonymous(), PUBLIC_KEY)));
  });

  it("lets a friend check whether a public key exists (missing doc)", async () => {
    await seed({ [`users/${ME}/friendships/${FRIEND}`]: { createdAt: 1 } });

    await assertSucceeds(getDoc(doc(as(FRIEND), PUBLIC_KEY)));
    await assertFails(getDoc(doc(as(OTHER), PUBLIC_KEY)));
  });

  it("lets only the user create their public key (PK2)", async () => {
    await assertFails(setDoc(doc(as(OTHER), PUBLIC_KEY), budgetPublicKey()));
    await assertFails(setDoc(doc(anonymous(), PUBLIC_KEY), budgetPublicKey()));
    await assertSucceeds(setDoc(doc(as(ME), PUBLIC_KEY), budgetPublicKey()));
  });

  it("never updates the public key (PK2)", async () => {
    await seed({ [PUBLIC_KEY]: budgetPublicKey() });

    await assertFails(setDoc(doc(as(ME), PUBLIC_KEY), budgetPublicKey({ publicKey: Bytes.fromUint8Array(new Uint8Array(65).fill(9)) })));
    await assertFails(setDoc(doc(as(ME), PUBLIC_KEY), budgetPublicKey({ createdAt: 2 })));
  });

  it("denies an invalid envelope (PK3)", async () => {
    const db = as(ME);

    await assertFails(setDoc(doc(db, PUBLIC_KEY), budgetPublicKey({ publicKey: bytes(64) })));
    await assertFails(setDoc(doc(db, PUBLIC_KEY), budgetPublicKey({ publicKey: "not bytes" })));
    await assertFails(setDoc(doc(db, PUBLIC_KEY), budgetPublicKey({ name: "extra" })));
    await assertFails(setDoc(doc(db, PUBLIC_KEY), { publicKey: bytes(65) }));
  });

  it("lets only the user delete their public key (PK2, Reset budget)", async () => {
    await seed({ [PUBLIC_KEY]: budgetPublicKey() });

    await assertFails(deleteDoc(doc(as(OTHER), PUBLIC_KEY)));
    await assertSucceeds(deleteDoc(doc(as(ME), PUBLIC_KEY)));
  });
});
