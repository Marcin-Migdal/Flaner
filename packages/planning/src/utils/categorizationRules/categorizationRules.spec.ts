import { describe, expect, it } from "vitest";
import type { BudgetCategoryTree, BudgetRule } from "../../api/budget";
import {
  cachedGuessCategory,
  cleanKeyword,
  deleteRule,
  editRule,
  guessCategory,
  learnRule,
  maskAccountNumber,
  matchRule,
  normalizeAccountNumber,
  normalizeKeyword,
  ruleId,
  type RuleSubject,
} from "./categorizationRules";

const subject = (overrides: Partial<RuleSubject> = {}): RuleSubject => ({
  type: "expense",
  payee: "",
  description: "",
  ...overrides,
});

type RuleOptions = { type?: BudgetRule["type"]; description?: string[] };

const byPayee = (payeeKeywords: string[], categoryId: string, { type = "expense", description = [] }: RuleOptions = {}): BudgetRule => ({
  type,
  payeeKeywords,
  descriptionKeywords: description,
  categoryId,
});

const byAccount = (
  account: string,
  categoryId: string,
  { type = "expense", description = [], payee = "Jan Kowalski" }: RuleOptions & { payee?: string } = {},
): BudgetRule => ({ type, account, payeeKeywords: [], descriptionKeywords: description, categoryId, payee });

const JAN = "61109010140000071219812874";

describe("normalizeAccountNumber", () => {
  it("keeps the digits of a Polish number, without spaces, apostrophes and the PL prefix", () => {
    expect(normalizeAccountNumber("PL61 1090 1014 0000 0712 1981 2874")).toBe(JAN);
    expect(normalizeAccountNumber("61'1090'1014'0000'0712'1981'2874")).toBe(JAN);
    expect(normalizeAccountNumber("pl61109010140000071219812874")).toBe(JAN);
    expect(normalizeAccountNumber("PL61-1090-1014.0000")).toBe("61109010140000");
  });

  it("keeps a foreign number whole", () => {
    expect(normalizeAccountNumber("DE89 3704 0044 0532 0130 00")).toBe("DE89370400440532013000");
  });

  it("gives null for an empty number", () => {
    expect(normalizeAccountNumber(" ' ")).toBeNull();
    expect(normalizeAccountNumber(undefined)).toBeNull();
  });
});

describe("normalizeKeyword", () => {
  it("lower-cases, drops digits and collapses whitespace", () => {
    expect(normalizeKeyword("  BIEDRONKA 1234   Warszawa ")).toBe("biedronka warszawa");
    expect(normalizeKeyword("Żabka Z4021 K.1")).toBe("żabka z k.");
  });
});

describe("cleanKeyword", () => {
  it("drops numbers, letterless leftovers and a trailing country code; keeps cities and store names", () => {
    expect(cleanKeyword("SKLEP ALFA 72 WARSZAWA POL")).toBe("sklep alfa warszawa");
    expect(cleanKeyword("UBR* PENDING.UBER.COM AMSTERDAM NLD")).toBe("ubr* pending.uber.com amsterdam");
    expect(cleanKeyword("Opłata 12-03 -- za kartę")).toBe("opłata za kartę");
    expect(cleanKeyword("Czynsz grudzien")).toBe("czynsz grudzien");
    expect(cleanKeyword("12/03")).toBe("");
  });

  it("keeps a three-letter word that is no country code, or is the only word", () => {
    expect(cleanKeyword("Przelew za gaz")).toBe("przelew za gaz");
    expect(cleanKeyword("POL")).toBe("pol");
  });
});

describe("matchRule", () => {
  const winner = (rules: BudgetRule[], transaction: RuleSubject) => matchRule(rules, transaction)?.categoryId ?? null;

  it("account + description beats the account alone; without the description keyword the account rule wins", () => {
    const rules = [byAccount(JAN, "other-income"), byAccount(JAN, "rent", { description: ["czynsz"] })];
    expect(winner(rules, subject({ counterpartyAccount: JAN, description: "Czynsz grudzien" }))).toBe("rent");
    expect(winner(rules, subject({ counterpartyAccount: JAN, description: "Jedzonko" }))).toBe("other-income");
  });

  it("an account beats payee keywords, whatever the keyword count", () => {
    const rules = [byAccount(JAN, "rent"), byPayee(["kowalski jan"], "gifts", { description: ["prezent"] })];
    expect(winner(rules, subject({ counterpartyAccount: JAN, payee: "KOWALSKI JAN", description: "prezent" }))).toBe("rent");
  });

  it("two keywords beat one; a rule needing a missing keyword does not match", () => {
    const rules = [byPayee(["uber", "eats"], "food"), byPayee(["uber"], "taxi")];
    expect(winner(rules, subject({ payee: "UBER *EATS AMSTERDAM" }))).toBe("food");
    expect(winner(rules, subject({ payee: "UBR* PENDING.UBER.COM AMSTERDAM NLD" }))).toBe("taxi");
  });

  it("the longer keyword wins a count tie; the latest rule wins a full tie", () => {
    expect(winner([byPayee(["sklep alfa"], "groceries"), byPayee(["sklep"], "shopping")], subject({ payee: "Sklep Alfa" }))).toBe(
      "groceries",
    );
    expect(winner([byPayee(["sklep"], "groceries"), byPayee(["sklep"], "shopping", { type: "expense" })], subject({ payee: "Sklep" }))).toBe(
      "shopping",
    );
  });

  it("a keyword must start a word, but need not end one", () => {
    const uber = [byPayee(["uber"], "taxi")];
    expect(winner(uber, subject({ payee: "HUBERTA 12 SP. Z O.O." }))).toBeNull();
    expect(winner(uber, subject({ payee: "UBEREATS" }))).toBe("taxi");
    expect(winner(uber, subject({ payee: "UBR* PENDING.UBER.COM" }))).toBe("taxi");
    expect(winner([byPayee(["zabk"], "groceries")], subject({ payee: "ZABKA Z5123 K.1 KRAKOW POL" }))).toBe("groceries");
    expect(winner([byPayee(["zabka"], "groceries")], subject({ payee: "ZABKA Z5123 K.1 GDANSK POL" }))).toBe("groceries");
  });

  it("matches a multi-word keyword as one phrase starting a word", () => {
    const rules = [byPayee(["sklep alfa"], "groceries")];
    expect(winner(rules, subject({ payee: "SKLEP ALFA 72 WARSZAWA POL" }))).toBe("groceries");
    expect(winner(rules, subject({ payee: "SKLEP 12-03 ALFA" }))).toBe("groceries");
    expect(winner(rules, subject({ payee: "ALFA SKLEP" }))).toBeNull();
    expect(winner(rules, subject({ payee: "MINISKLEP ALFA" }))).toBeNull();
  });

  it("needs every description keyword to start a word in the description, not the payee", () => {
    const rules = [byPayee(["jan"], "rent", { description: ["czynsz"] })];
    expect(winner(rules, subject({ payee: "Jan", description: "za czynsz" }))).toBe("rent");
    expect(winner(rules, subject({ payee: "Jan czynsz", description: "" }))).toBeNull();
  });

  it("matches rules of the transaction's type only", () => {
    const rules = [byPayee(["salary"], "salary", { type: "income" })];
    expect(winner(rules, subject({ payee: "Salary" }))).toBeNull();
    expect(winner(rules, subject({ type: "income", payee: "Salary November" }))).toBe("salary");
  });
});

describe("learnRule", () => {
  it("the first category of an account teaches an account rule, with the payee as its label", () => {
    const transaction = subject({ payee: "Jan Kowalski", counterpartyAccount: "PL61 1090 1014 0000 0712 1981 2874" });
    expect(learnRule([], transaction, "housing")).toEqual([byAccount(JAN, "housing")]);
  });

  it("the first category without an account teaches a cleaned payee keyword rule (card row)", () => {
    const card = subject({ payee: "SKLEP ALFA 72 WARSZAWA POL", description: "PŁATNOŚĆ KARTĄ ONLINE" });
    expect(learnRule([], card, "groceries")).toEqual([byPayee(["sklep alfa warszawa"], "groceries")]);
  });

  it("teaches nothing when the rules already give that category, or without payee text", () => {
    const rules = [byPayee(["sklep alfa"], "groceries")];
    expect(learnRule(rules, subject({ payee: "Sklep Alfa Kraków" }), "groceries")).toBe(rules);
    const none: BudgetRule[] = [];
    expect(learnRule(none, subject({ payee: "1234", description: "Czynsz" }), "housing")).toBe(none);
  });

  it("a disagreeing change adds a description keyword rule and leaves the general rule untouched", () => {
    const rules = [byAccount(JAN, "other-income")];
    const transfer = subject({ payee: "Jan Kowalski", counterpartyAccount: JAN, description: "Czynsz grudzien" });
    expect(learnRule(rules, transfer, "rent")).toEqual([
      byAccount(JAN, "other-income"),
      byAccount(JAN, "rent", { description: ["czynsz grudzien"] }),
    ]);
  });

  it("a disagreeing change with no description text changes nothing", () => {
    const rules = [byAccount(JAN, "other-income")];
    expect(learnRule(rules, subject({ payee: "Jan Kowalski", counterpartyAccount: JAN, description: "12.03" }), "rent")).toBe(rules);
  });

  it("re-teaching a rule identical to the matched one only updates its category (as the latest rule)", () => {
    const rules = [byAccount(JAN, "rent", { description: ["czynsz grudzien"] }), byAccount(JAN, "other-income")];
    const transfer = subject({ payee: "Jan Kowalski", counterpartyAccount: JAN, description: "Czynsz grudzien" });
    expect(learnRule(rules, transfer, "savings")).toEqual([
      byAccount(JAN, "other-income"),
      byAccount(JAN, "savings", { description: ["czynsz grudzien"] }),
    ]);
  });

  it("the rent / food sequence: each kind of transfer keeps its own category", () => {
    const transfer = (description: string) => subject({ payee: "Jan Kowalski", counterpartyAccount: JAN, description });
    let rules = learnRule([], transfer("Czynsz grudzien"), "other-income");
    rules = learnRule(rules, transfer("Czynsz grudzien"), "rent");
    rules = learnRule(rules, transfer("Jedzonko"), "food");

    expect(matchRule(rules, transfer("Czynsz grudzien"))?.categoryId).toBe("rent");
    expect(matchRule(rules, transfer("Jedzonko"))?.categoryId).toBe("food");
    // The general rule still catches anything else from Jan
    expect(matchRule(rules, transfer("Oszczędności"))?.categoryId).toBe("other-income");
    // January's title does not match the learned December keyword until the user shortens it
    expect(matchRule(rules, transfer("Czynsz styczen"))?.categoryId).toBe("other-income");
  });

  it("keeps rules of the other type apart", () => {
    const rules = [byPayee(["refund"], "returns", { type: "income" })];
    expect(learnRule(rules, subject({ payee: "Refund" }), "fees")).toEqual([rules[0], byPayee(["refund"], "fees")]);
  });
});

describe("Rules tab edits", () => {
  const rules = [
    byPayee(["sklep alfa warszawa"], "groceries"),
    byPayee(["sklep alfa"], "shopping"),
    byAccount(JAN, "rent", { description: ["czynsz"] }),
  ];

  it("changes a rule's category; the rule becomes the latest", () => {
    expect(editRule(rules, ruleId(rules[0]), { categoryId: "fees" })).toEqual([rules[1], rules[2], byPayee(["sklep alfa warszawa"], "fees")]);
  });

  it("edits keywords freely, normalized; an identity is order-independent", () => {
    const edited = editRule(rules, ruleId(rules[2]), { descriptionKeywords: ["  CZYNSZ ", "Mieszkanie 4"] });
    expect(edited.at(-1)).toEqual(byAccount(JAN, "rent", { description: ["czynsz", "mieszkanie"] }));
    expect(ruleId(byPayee(["b", "a"], "x"))).toBe(ruleId(byPayee(["a", "b"], "y")));
  });

  it("turns the account off in favour of payee keywords", () => {
    const edited = editRule(rules, ruleId(rules[2]), { account: false, payeeKeywords: ["Jan Kowalski"] });
    expect(edited.at(-1)).toEqual({ ...byPayee(["jan kowalski"], "rent", { description: ["czynsz"] }), payee: "Jan Kowalski" });
  });

  it("refuses an empty keyword or a rule with neither an account nor a payee keyword", () => {
    expect(editRule(rules, ruleId(rules[0]), { payeeKeywords: [] })).toBe(rules);
    expect(editRule(rules, ruleId(rules[0]), { payeeKeywords: ["  12 "] })).toBe(rules);
    expect(editRule(rules, ruleId(rules[2]), { descriptionKeywords: ["--"] })).toBe(rules);
    expect(editRule(rules, ruleId(rules[2]), { account: false })).toBe(rules);
  });

  it("an edit colliding with another rule's identity replaces it", () => {
    expect(editRule(rules, ruleId(rules[0]), { payeeKeywords: ["Sklep Alfa"] })).toEqual([rules[2], byPayee(["sklep alfa"], "groceries")]);
  });

  it("the edited rule wins a full tie, even when the edit changes nothing", () => {
    const tied = [byPayee(["alfa"], "groceries"), byPayee(["beta"], "shopping")];
    const transaction = subject({ payee: "Alfa Beta" });
    expect(matchRule(tied, transaction)?.categoryId).toBe("shopping");
    expect(matchRule(editRule(tied, ruleId(tied[0]), {}), transaction)?.categoryId).toBe("groceries");
    expect(matchRule(editRule(tied, ruleId(tied[0]), { payeeKeywords: ["Alfa"] }), transaction)?.categoryId).toBe("groceries");
  });

  it("deletes a rule", () => {
    expect(deleteRule(rules, ruleId(rules[1]))).toEqual([rules[0], rules[2]]);
  });
});

describe("guessCategory", () => {
  const tree: BudgetCategoryTree = {
    expense: [{ id: "food", name: "Food", icon: "utensils", color: 1, subcategories: [{ id: "groceries", name: "Groceries" }] }],
    income: [],
  };

  it("gives the matched rule's category while it is still in the tree", () => {
    expect(guessCategory([byPayee(["biedronka"], "groceries")], tree, subject({ payee: "Biedronka" }))).toBe("groceries");
    expect(guessCategory([byPayee(["biedronka"], "deleted")], tree, subject({ payee: "Biedronka" }))).toBeNull();
    expect(guessCategory([], tree, subject({ payee: "Biedronka" }))).toBeNull();
  });
});

describe("maskAccountNumber", () => {
  it("shows only the last four characters", () => {
    expect(maskAccountNumber(JAN)).toBe("•••• 2874");
    expect(maskAccountNumber("123")).toBe("•••• 123");
  });
});

describe("cachedGuessCategory", () => {
  const tree: BudgetCategoryTree = {
    expense: [{ id: "food", name: "Food", icon: "utensils", color: 1, subcategories: [{ id: "groceries", name: "Groceries" }] }],
    income: [],
  };

  it("guesses as guessCategory, once per transaction object", () => {
    const guess = cachedGuessCategory([byPayee(["biedronka"], "groceries")], tree);
    const row = subject({ payee: "Biedronka" });

    expect(guess(row)).toBe("groceries");
    expect(guess(subject({ payee: "Lidl" }))).toBeNull();
    // An edited row is a new object, so it is guessed again; the same object keeps its first guess
    row.payee = "Lidl";
    expect(guess(row)).toBe("groceries");
    expect(guess({ ...row })).toBeNull();
  });
});
