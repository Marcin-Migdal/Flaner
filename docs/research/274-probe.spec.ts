// Throwaway probe for #274 (research branch only, never merged). Loads its own inline ruleset,
// never the real firestore.rules. Run it by copying it into firestore-tests/ (picked up by that config):
//   cp docs/research/274-probe.spec.ts firestore-tests/zz274probe.spec.ts
//   npx firebase emulators:exec --only firestore --project demo-flaner \
//     "npx vitest run --config firestore-tests/vitest.config.ts --testTimeout 60000 zz274probe"
// Result on 2026-12-06 (firebase-tools 15.34.1 emulator, @firebase/rules-unit-testing 5.0.2, JDK 21): 19/19 passed.
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDocs, query, setDoc, where, writeBatch, type Firestore } from "firebase/firestore";

const RULES = `
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function account(id) { return /databases/$(database)/documents/budget_accounts/$(id); }

    match /budget_accounts/{id} {
      allow read: if request.auth.uid in resource.data.memberIds;
      // probe only: any signed-in user may add themselves (stands in for the invite-accept rule)
      allow update: if request.auth != null;
    }

    // Q1a: membership only through get() on the query's accountId
    match /months_get/{id} {
      allow read: if request.auth.uid in get(account(resource.data.accountId)).data.memberIds;
    }
    // Q1b: own memberIds first, then get()
    match /months_or/{id} {
      allow read: if request.auth.uid in resource.data.memberIds ||
        request.auth.uid in get(account(resource.data.accountId)).data.memberIds;
    }
    // Q1c: get() first, then own memberIds (does an unresolvable get() poison the ||?)
    match /months_or_rev/{id} {
      allow read: if request.auth.uid in get(account(resource.data.accountId)).data.memberIds ||
        request.auth.uid in resource.data.memberIds;
    }

    // Q2: every write's rule reads the same account doc after the batch
    match /months_same/{id} {
      allow create, update: if request.auth.uid in getAfter(account(request.resource.data.accountId)).data.memberIds &&
        request.resource.data.memberIds == getAfter(account(request.resource.data.accountId)).data.memberIds;
    }
    // Q2: every write's rule reads the same account doc with get() (state before the batch)
    match /months_same_get/{id} {
      allow create, update: if request.auth.uid in get(account(request.resource.data.accountId)).data.memberIds;
    }
    // Q2 control: every write's rule reads a different doc
    match /months_distinct/{id} {
      allow create: if !exists(/databases/$(database)/documents/missing/$(id));
    }
  }
}`;

const A = "accA";
const B = "accB";
const OWNER = "owner";
const FRIEND = "friend";
const STRANGER = "stranger";

let env: RulesTestEnvironment;
const as = (uid: string): Firestore => env.authenticatedContext(uid).firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-flaner",
    firestore: { rules: RULES, host: "127.0.0.1", port: 8080 },
  });
});
afterEach(() => env.clearFirestore());
afterAll(() => env.cleanup());

const seed = (docs: Record<string, object>) =>
  env.withSecurityRulesDisabled(async (ctx) => {
    for (const [p, d] of Object.entries(docs)) await setDoc(doc(ctx.firestore(), p), d);
  });

// FRIEND is in the account's memberIds but in no month's memberIds (state right after accepting)
const seedAccounts = (coll: string) =>
  seed({
    [`budget_accounts/${A}`]: { memberIds: [OWNER, FRIEND] },
    [`budget_accounts/${B}`]: { memberIds: [OWNER] },
    [`${coll}/${A}_2026-11`]: { accountId: A, memberIds: [OWNER] },
    [`${coll}/${A}_2026-12`]: { accountId: A, memberIds: [OWNER] },
    [`${coll}/${B}_2026-12`]: { accountId: B, memberIds: [OWNER] },
  });

describe("Q1 list by accountId through get()", () => {
  for (const coll of ["months_get", "months_or", "months_or_rev"]) {
    describe(coll, () => {
      it("account member not in months' memberIds lists the account's months by accountId ==", async () => {
        await seedAccounts(coll);
        const res = await assertSucceeds(getDocs(query(collection(as(FRIEND), coll), where("accountId", "==", A))));
        expect(res.docs.map((d) => d.id).sort()).toEqual([`${A}_2026-11`, `${A}_2026-12`]);
      });
      it("non-member of the account is denied", async () => {
        await seedAccounts(coll);
        await assertFails(getDocs(query(collection(as(STRANGER), coll), where("accountId", "==", A))));
        await assertFails(getDocs(query(collection(as(FRIEND), coll), where("accountId", "==", B))));
      });
      it("query without an accountId equality is denied for the account member", async () => {
        await seedAccounts(coll);
        await assertFails(getDocs(collection(as(FRIEND), coll)));
      });
      it("accountId in [A, B] is denied when the caller is a member of only one", async () => {
        await seedAccounts(coll);
        await assertFails(getDocs(query(collection(as(FRIEND), coll), where("accountId", "in", [A, B]))));
      });
      it("owner keeps listing by memberIds array-contains", async () => {
        await seedAccounts(coll);
        const q = query(collection(as(OWNER), coll), where("memberIds", "array-contains", OWNER));
        if (coll === "months_get") await assertFails(getDocs(q));
        else expect((await assertSucceeds(getDocs(q))).docs).toHaveLength(3);
      });
    });
  }
});

describe("Q2 document access calls in one batch", () => {
  const batchOf = async (uid: string, coll: string, n: number, addSelfToAccount: boolean) => {
    const db = as(uid);
    const batch = writeBatch(db);
    if (addSelfToAccount) batch.update(doc(db, `budget_accounts/${A}`), { memberIds: [OWNER, uid] });
    for (let i = 0; i < n; i++) {
      batch.set(doc(db, `${coll}/${A}_${String(i).padStart(4, "0")}`), { accountId: A, memberIds: [OWNER, uid] });
    }
    return batch.commit();
  };

  it("control: 21 writes each reading a different doc exceed the 20-call limit", async () => {
    await assertSucceeds(batchOf(FRIEND, "months_distinct", 20, false));
    await env.clearFirestore();
    await assertFails(batchOf(FRIEND, "months_distinct", 21, false));
  });

  it("accept: account update + 499 month writes, each getAfter() on the same account doc (twice per rule)", async () => {
    await seed({ [`budget_accounts/${A}`]: { memberIds: [OWNER] } });
    await assertSucceeds(batchOf(FRIEND, "months_same", 499, true));
  });

  it("500 month writes, each get() on the same account doc", async () => {
    await seed({ [`budget_accounts/${A}`]: { memberIds: [OWNER, FRIEND] } });
    await assertSucceeds(batchOf(FRIEND, "months_same_get", 500, false));
  });

  it("same-doc batch still enforces the rule (stranger denied)", async () => {
    await seed({ [`budget_accounts/${A}`]: { memberIds: [OWNER] } });
    await assertFails(batchOf(STRANGER, "months_same_get", 30, false));
  });
});
