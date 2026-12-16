import type { BudgetCategoryTree, BudgetRule, BudgetRuleChanges, BudgetTransaction } from "../../api/budget";
import { resolveTransactionCategory } from "../monthLedger";

/**
 * The counterparty's account number as a rule key: separators (spaces, apostrophes, dashes, dots) stripped, a
 * Polish number without its `PL` prefix (digits only), a foreign number kept whole. `null` when nothing is left.
 */
export const normalizeAccountNumber = (raw: string | null | undefined): string | null => {
  const compact = (raw ?? "").replace(/[^\p{L}\d]/gu, "").toUpperCase();
  const number = /^PL\d+$/.test(compact) ? compact.slice(2) : compact;
  return number || null;
};

/** A payee or description as a keyword: lower case, digits removed, whitespace collapsed. */
export const normalizeKeyword = (text: string): string => text.toLowerCase().replace(/\d/g, "").replace(/\s+/g, " ").trim();

/** What a rule looks at in a transaction. */
export type RuleSubject = Pick<BudgetTransaction, "type" | "payee" | "description" | "counterpartyAccount">;

/**
 * `normalizeKeyword` without the tokens that have no letters (`--` and `/` left over from dates and numbers), for
 * texts and keywords alike (learned or typed in the Rules tab), so a learned keyword always matches the transaction
 * it was learned from.
 */
export const letterWords = (text: string) =>
  normalizeKeyword(text)
    .split(" ")
    .filter((token) => /\p{L}/u.test(token))
    .join(" ");

// ISO 3166-1 alpha-3: card rows end with the merchant's country (`... WARSZAWA POL`)
const COUNTRY_CODES = new Set(
  (
    "abw afg ago aia ala alb and are arg arm asm ata atf atg aus aut aze bdi bel ben bes bfa bgd bgr bhr bhs bih blm " +
    "blr blz bmu bol bra brb brn btn bvt bwa caf can cck che chl chn civ cmr cod cog cok col com cpv cri cub cuw cxr " +
    "cym cyp cze deu dji dma dnk dom dza ecu egy eri esh esp est eth fin fji flk fra fro fsm gab gbr geo ggy gha gib " +
    "gin glp gmb gnb gnq grc grd grl gtm guf gum guy hkg hmd hnd hrv hti hun idn imn ind iot irl irn irq isl isr ita " +
    "jam jey jor jpn kaz ken kgz khm kir kna kor kwt lao lbn lbr lby lca lie lka lso ltu lux lva mac maf mar mco mda " +
    "mdg mdv mex mhl mkd mli mlt mmr mne mng mnp moz mrt msr mtq mus mwi mys myt nam ncl ner nfk nga nic niu nld nor " +
    "npl nru nzl omn pak pan pcn per phl plw png pol pri prk prt pry pse pyf qat reu rou rus rwa sau sdn sen sgp sgs " +
    "shn sjm slb sle slv smr som spm srb ssd stp sur svk svn swe swz sxm syc syr tca tcd tgo tha tjk tkl tkm tls ton " +
    "tto tun tur tuv twn tza uga ukr umi ury usa uzb vat vct ven vgb vir vnm vut wlf wsm yem zaf zmb zwe"
  ).split(" "),
);

/**
 * A payee or description as a learned keyword: `normalizeKeyword`, tokens without letters dropped and a trailing
 * country code dropped (when a word is left). Cities and store names stay; the user shortens it in the Rules tab.
 */
export const cleanKeyword = (text: string): string => {
  const tokens = letterWords(text).split(" ");
  if (tokens.length > 1 && COUNTRY_CODES.has(tokens[tokens.length - 1])) tokens.pop();
  return tokens.join(" ");
};

/** Whether the keyword occurs at the start of the text or right after a character that is not a letter or digit. */
const startsWord = (text: string, keyword: string) => {
  for (let at = text.indexOf(keyword); at !== -1; at = text.indexOf(keyword, at + 1)) {
    if (at === 0 || !/[\p{L}\p{N}]/u.test(text[at - 1])) return true;
  }
  return false;
};

const keywordsOf = (rule: BudgetRule) => [...rule.payeeKeywords, ...rule.descriptionKeywords];

/** How specific a rule is, compared in order: an account, the keyword count, the total keyword length. */
const specificity = (rule: BudgetRule) => {
  const keywords = keywordsOf(rule);
  return [rule.account ? 1 : 0, keywords.length, keywords.join("").length];
};

const isAtLeastAsSpecific = (rule: BudgetRule, than: BudgetRule) => {
  const [a, b] = [specificity(rule), specificity(than)];
  const differs = a.findIndex((value, index) => value !== b[index]);
  return differs === -1 || a[differs] > b[differs];
};

/**
 * The rule that categorizes the transaction: of the rules of its type whose account (if any) and every keyword match,
 * the most specific; the latest wins a full tie.
 */
export const matchRule = (rules: BudgetRule[], subject: RuleSubject): BudgetRule | null => {
  const account = normalizeAccountNumber(subject.counterpartyAccount);
  const payee = letterWords(subject.payee);
  const description = letterWords(subject.description);
  const matches = (rule: BudgetRule) =>
    rule.type === subject.type &&
    (!rule.account || rule.account === account) &&
    rule.payeeKeywords.every((keyword) => startsWord(payee, keyword)) &&
    rule.descriptionKeywords.every((keyword) => startsWord(description, keyword));

  return rules.reduce<BudgetRule | null>(
    (best, rule) => (matches(rule) && (!best || isAtLeastAsSpecific(rule, best)) ? rule : best),
    null,
  );
};

/** A rule's identity: type, account and both keyword sets (order-independent). */
export const ruleId = ({ type, account, payeeKeywords, descriptionKeywords }: BudgetRule) =>
  JSON.stringify([type, account ?? null, [...payeeKeywords].sort(), [...descriptionKeywords].sort()]);

/** The rules with the rule as the latest, replacing any rule with its identity (and `replacing`, when given). */
const putLatest = (rules: BudgetRule[], rule: BudgetRule, replacing?: BudgetRule) => [
  ...rules.filter((existing) => existing !== replacing && ruleId(existing) !== ruleId(rule)),
  rule,
];

/**
 * The rules after the user set or changed the transaction's category. The counterparty is the account number, else
 * the cleaned payee (no payee text: nothing learned). No matching rule: a rule for the counterparty is added. A rule
 * giving another category: a narrower rule (counterparty + cleaned description) is added — or, when it is that rule,
 * only its category changes — so the general rule keeps categorizing everything else. The same array when nothing is
 * learned.
 */
export const learnRule = (rules: BudgetRule[], subject: RuleSubject, categoryId: string): BudgetRule[] => {
  const account = normalizeAccountNumber(subject.counterpartyAccount);
  const payee = subject.payee.trim();
  const payeeKeyword = cleanKeyword(payee);
  if (!account && !payeeKeyword) return rules;

  const best = matchRule(rules, subject);
  if (best?.categoryId === categoryId) return rules;

  const description = best ? cleanKeyword(subject.description) : "";
  if (best && !description) return rules;
  const rule: BudgetRule = {
    type: subject.type,
    ...(account ? { account } : {}),
    payeeKeywords: account ? [] : [payeeKeyword],
    descriptionKeywords: description ? [description] : [],
    categoryId,
    ...(account && payee ? { payee } : {}),
  };
  return putLatest(rules, rule);
};

/** Keywords as typed in the Rules tab, normalized and without repeats; `null` when one is left empty. */
const editedKeywords = (keywords: string[]) => {
  const normalized = keywords.map(letterWords);
  return normalized.every(Boolean) ? [...new Set(normalized)] : null;
};

/**
 * Rules tab: a new category, keywords and / or the account turned off. Refused (the same array) when a keyword is
 * empty or the rule would have neither an account nor a payee keyword. The edited rule becomes the latest and
 * replaces a rule it now equals.
 */
export const editRule = (rules: BudgetRule[], id: string, changes: BudgetRuleChanges): BudgetRule[] => {
  const rule = rules.find((existing) => ruleId(existing) === id);
  if (!rule) return rules;
  const account = changes.account === false ? undefined : rule.account;
  const payeeKeywords = account ? [] : editedKeywords(changes.payeeKeywords ?? rule.payeeKeywords);
  const descriptionKeywords = editedKeywords(changes.descriptionKeywords ?? rule.descriptionKeywords);
  if (!payeeKeywords || !descriptionKeywords || (!account && payeeKeywords.length === 0)) return rules;

  const edited: BudgetRule = {
    type: rule.type,
    ...(account ? { account } : {}),
    payeeKeywords,
    descriptionKeywords,
    categoryId: changes.categoryId ?? rule.categoryId,
    ...(rule.payee ? { payee: rule.payee } : {}),
  };
  return putLatest(rules, edited, rule);
};

export const deleteRule = (rules: BudgetRule[], id: string): BudgetRule[] =>
  rules.filter((rule) => ruleId(rule) !== id);

/** The category the rules guess for a new transaction, or `null` (no rule, or its category was deleted). */
export const guessCategory = (rules: BudgetRule[], tree: BudgetCategoryTree, subject: RuleSubject): string | null => {
  const categoryId = matchRule(rules, subject)?.categoryId ?? null;
  return categoryId && resolveTransactionCategory(tree, { type: subject.type, categoryId }) ? categoryId : null;
};

/**
 * `guessCategory` for many transactions against the same rules and tree, each worked out once per transaction object:
 * a long list asks again on every render, and an unchanged row keeps its object.
 */
export const cachedGuessCategory = (rules: BudgetRule[], tree: BudgetCategoryTree) => {
  const guesses = new WeakMap<RuleSubject, string | null>();
  return (subject: RuleSubject) => {
    const cached = guesses.get(subject);
    if (cached !== undefined) return cached;
    const guess = guessCategory(rules, tree, subject);
    guesses.set(subject, guess);
    return guess;
  };
};

/** An account number as the Rules tab shows it: only its last four characters. */
export const maskAccountNumber = (number: string) => `•••• ${number.slice(-4)}`;
