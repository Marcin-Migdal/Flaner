# Categorization rules: counterparty + description keywords, ranked by specificity

Research for #339 (part of #338). Decided with the maintainer in a `/grill-with-docs` session on 2026-12-13. Input for `/to-spec 338`.

## Problem (from #338)

1. **One counterparty, several purposes.** Three standing transfers from one friend share an account number. Today one account-number rule exists per account and type, so the last category change overwrites it and the other transfers are miscategorized every month.
2. **Keywords too specific.** The whole normalized payee becomes the key (`sklep alfa warszawa pol`), so the same merchant in another city is not matched.
3. **No way to opt out.** Every category change overwrites the rule it disagrees with, so a one-off change ruins a good rule.

## Facts the design rests on

- **A stored transaction always has a payee.** The statement parsers (`statementParser/millennium.ts`, `importTemplate.ts`) move the description into the payee when the file has no counterparty name. This applies to card rows: payee `SKLEP ALFA 72 WARSZAWA POL` with the card date suffix stripped, description `PŁATNOŚĆ KARTĄ ONLINE`, which is the transaction kind. A row with neither name nor description, such as a fee, gets the transaction kind as its payee.
- **The payee names the counterparty and the description says what the transaction was for.** For transfers, the description is the transfer title (`Czynsz grudzien`).
- **Normalization stays as it is.** Lower case, digits removed, whitespace collapsed (`normalizeKeyword`). Account numbers are normalized by `normalizeAccountNumber`.

## Rule shape

```ts
type BudgetRule = {
  type: BudgetCategoryType;
  /** Counterparty account number (normalized). When set, the payee keywords are empty and `payee` is only a label. */
  account?: string;
  /** Each must start a word in the transaction's payee. At least one when there is no `account`. */
  payeeKeywords: string[];
  /** Each must start a word in the transaction's description. Optional (0..n). */
  descriptionKeywords: string[];
  categoryId: string;
  /** Label for the Rules tab: the payee of the transaction that taught the rule. */
  payee?: string;
};
```

- The counterparty is identified **either** by the account number **or** by payee keywords, never both. The `kind` field goes away because the shape now says what it used to say.
- A rule with only description keywords is invalid. A description without a counterparty is too ambiguous, and such a rule could not be learned anyway.
- Identity: `type` + `account` + the set of payee keywords + the set of description keywords. No two rules share an identity.
- Today's rule kinds map onto special cases: an account-number rule becomes `{ account, payeeKeywords: [], descriptionKeywords: [] }`, and a keyword rule becomes `{ payeeKeywords: [key], descriptionKeywords: [] }`.

## Matching

A rule matches a transaction when all of these hold:

- the `type` is equal;
- if the rule has an `account`, it equals the normalized `counterpartyAccount`;
- every payee keyword **starts a word** in the normalized payee;
- every description keyword starts a word in the normalized description.

"Starts a word" means the keyword occurs at the start of the text, or right after a character that is not a letter or digit (space, dot, dash, `*`…). It does not need to end at a word boundary:

- `uber` matches `pending.uber.com` and `ubereats`, but not `huberta`;
- `zabk` matches `zabka`;
- a multi-word keyword such as `sklep alfa` is matched as one phrase starting a word.

Today's plain `includes` is replaced.

### Priority (most specific wins)

1. A rule with an account number beats one without.
2. Then more keywords, counting payee and description keywords together.
3. Then the longer total keyword length.
4. Then the most recently learned or edited rule.

There is no manual order and no per-rule priority.

### Worked examples

| Rules | Transaction | Winner | Why |
|---|---|---|---|
| A: account 1234 → Other income; B: account 1234 + desc [`czynsz`] → Rent | from 1234, desc `czynsz grudzien` | B | both have the account; B has 1 keyword, A has 0 |
| same A, B | from 1234, desc `jedzonko` | A | B does not match (no `czynsz`) |
| A: account 1234 → Rent; C: payee [`kowalski jan`] → Gifts | from 1234, payee `KOWALSKI JAN` | A | an account beats no account, whatever the keyword count |
| D: payee [`uber`, `eats`] → Food; E: payee [`uber`] → Taxi | payee `UBER *EATS AMSTERDAM` | D | 2 keywords beat 1 |
| same D, E | payee `UBR* PENDING.UBER.COM AMSTERDAM NLD` | E | D needs `eats` |
| F: payee [`zabka`] → Groceries | payee `ZABKA Z5123 K.1 KRAKOW POL` / `... GDANSK POL` | F | the store number and city do not matter once the keyword is shortened |
| G: payee [`uber`] → Taxi | payee `HUBERTA 12 SP. Z O.O.` | none | `uber` does not start a word there |

## Learning

Learning happens whenever the user sets or changes a transaction's category, as today (`learnRule`, `teachRules`). It stays simple and predictable: a learned rule is a plain copy of what the transaction says, and the user generalizes it in the Rules tab.

1. **Candidate identifier**, taken from the transaction:
   - with a counterparty account number: `account` (payee kept as the label);
   - otherwise: `payeeKeywords: [clean(payee)]`. A transaction with no payee text teaches nothing.
2. **Best match**: the winning rule for this transaction, using the priority above.
   - **Same category:** nothing is learned (as today).
   - **No match:** add the candidate identifier with no description keywords.
   - **Different category:** add a more specific rule: the candidate identifier + `descriptionKeywords: [clean(description)]`, if the description has any text left. If that rule is identical to the best match, only the best match's category changes. A rule with the same identity elsewhere is replaced. The rule that disagreed is **never overwritten** by a different rule.

`clean(text)` is `normalizeKeyword(text)` with tokens that have no letters dropped (`--` left over from dates) and a trailing three-letter country code dropped (`pol`, `nld`, as card rows end). Cities and store names stay in. The learned keyword is deliberately not shortened (for example to the first words), because the important word can be anywhere. The user shortens it in the Rules tab.

Known cost, accepted: for card rows the description is the transaction kind (`płatność kartą online`). A conflicting change on a card row therefore teaches `payee [sklep alfa warszawa] + desc [płatność kartą online]`, which also catches later online purchases at that shop in that city. The rule is visible in the Rules tab, where the user can edit or delete it.

There is no automatic cleanup of learned rules. The user deletes rules they do not need in the Rules tab.

### Learning examples

- First transfer from Jan (account 1234, desc `Czynsz grudzien`) set to Other income: learns `account 1234 → Other income`.
- Next month's transfer from Jan set to Rent: the best match `account 1234` gives Other income, so the app adds `account 1234 + desc [czynsz grudzien] → Rent`. In January the title `czynsz styczen` no longer matches. The user shortens the keyword to `czynsz` once, and it then matches every month.
- Card row `SKLEP ALFA 72 WARSZAWA POL` set to Groceries: learns `payee [sklep alfa warszawa] → Groceries`. The user shortens it to `sklep alfa` to cover other cities.

## Migration and backup

- **No migration.** The maintainer deletes the existing rules (the encrypted `budget_rules/{uid}` document) when this ships, and they are re-learned.
- The backup format (`utils/budgetBackup`) bumps to version 2 with the new rule shape. Rules in version 1 files are not imported. Recommendation for the spec: still read a version 1 file's categories, because the maintainer will export a categories-only backup before the change.
- Firestore rules: no change. The rules payload stays encrypted.

## Rules tab (Settings → Rules)

- **Table row:** the counterparty (`Kowalski Jan · •••• 1234`, or payee keyword chips), then "Description contains" chips (empty means any description), then the category and edit / delete actions. No "matches N transactions" preview.
- **Edit dialog:** a single dialog with no basic / advanced split:
  - **Category.**
  - **Counterparty:**
    - With an account number: an on / off toggle. When the toggle is on, the payee is only a label. When it is off, a list of payee keywords appears, prefilled with the cleaned payee, with "+ keyword" and × on each.
    - Without an account number: only that payee keyword list.
    - Turning the account off and saving drops the number from the rule. It can only be turned back on before saving.
  - **Description contains:** a list of description keywords (0..n) with "+ keyword" and × on each.
  - **Keywords** are free text, normalized and non-empty. Today's "only shorten" restriction (`shortenedKeyword`) goes away.
  - **Validation:** the account is on, or there is at least one payee keyword.
  - **Collision:** if an edit makes the rule identical to another, the other rule is removed and the edited rule replaces it (as today).
- The exact look of the dialog and table is designed in the Budget Settings design artifact (Rules tab) before implementation.

## Out of scope (deferred)

- **Creating rules by hand.** A hand-made rule has no access to a counterparty account number, so it would always lose to learned account rules (priority step 1). Revisit together with priority once the new rules have been used for a while.
- Manual ordering or per-rule priority.
- A "matches N transactions" preview.
- Automatic cleanup of unused rules.
- Taking the category from a recurring transaction (#338 option B) and asking on change (#338 option C).

## Affected code

- `utils/categorizationRules/`: new shape, `matchRule` (word-start, priority), `learnRule` (the conflict path), `clean`, `editRule` (free text, lists, account toggle), identity; remove `shortenedKeyword`.
- `api/budget/types.ts` (`BudgetRule`, `BudgetRuleChanges`), `api/budget/endpoints.ts` (`teachRules`, `writeRules`; payload shape only).
- `utils/budgetBackup/`: version 2.
- `views/BudgetSettingsView/components/BudgetRulesSection/`: the table and the new edit dialog.
- Callers of `guessCategory` (import preview, `memberEntries`) need no change beyond the shape.
- Tests: unit tests for matching, learning and editing (the worked examples above), the backup v2 spec, and the Rules section spec; existing emulator specs for rules updated to the new payload.
