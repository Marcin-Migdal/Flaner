# Rendering performance of long lists (import preview, Transactions, Settings categories and rules)

Research for #335. Measured on 2026-12-16 at commit `ce57048` (tip of `feature/347-budget-ux`). No product code ships with this document: every change below was a throwaway prototype.

Claims are marked where it matters: **measured** (this research), **source** (linked documentation or code), **inference** (my reading of the two).

## Answer

**One state change re-renders every row.** With 300 rows, checking a box, committing an amount, picking a category or expanding a row renders all 300 rows again and blocks the main thread for about 0.2 s on the test desktop and about 1.1 s at 4x CPU throttling. A Transactions edit does it three times: when the write starts, when it ends, and when the refetch arrives. No single function is hot. The cost is many small components per row (react-select, Radix tooltips, translations, buttons) times 300.

**First render has the same cause.** All rows mount in one uninterruptible block: 2417 ms in the import preview, 1755 ms on Transactions and 1162 ms on Rules at 4x throttling.

**Settings Categories is a different and smaller problem.** It shows 22 main rows, not hundreds. Opening it takes about 0.1 s at 4x and no measurable block unthrottled. Starting a drag, dropping and opening a row menu are its slow steps.

**Local development makes the lists about 3.5 to 7 times slower.** `npm run dev` serves React's development build in `StrictMode`. On the same unthrottled desktop, unchecking an import row takes 736 ms there against 200 ms in production. If the Categories tab was judged on localhost, that is the likely reason it feels slow (inference).

**Recommended plan, in order.** Steps 1 and 2 are the smallest change that does the job; the rest is worth doing only in this order.

1. **Re-render only the changed rows:** memoised rows with stable props in both lists and in Rules.
2. **Show the first 45 rows at once and the rest in a deferred render.** Every row still ends up in the DOM. The prototype used 20; the owner raised it to 45 on 2026-12-16 because their tall screen shows 42 rows ([cost of 45 rows](#45-rows-instead-of-20)).
3. **A static category chip until it is used**, and **tooltips mounted on hover.** They shorten the deferred commit and the Rules keyword edit.
4. **Cheaper menus and drags:** non-modal filter and row menus, and memoised row bodies in Settings Categories.
5. **`content-visibility: auto` in the import sheet only.** It makes scrolling Rules worse, so it is not a general rule.

Skip virtualization, a shared `TooltipProvider` and the React Compiler as the fix. The reasons are in [Options](#options).

### What the plan achieves

Main-thread block per interaction in ms at 4x throttling, 300 rows and 300 rules, medians. "Today" and "Full plan" are 10 runs each; "Steps 1-2" and the category filter row are 5 runs. Both plan columns include the deferred Rules search and suggestions input; the full plan also includes cached formatters, which turned out not to matter. The "Full plan" column combines two builds, because step 5 applies to the import sheet only: import and Categories come from `final-4x` (with `content-visibility`), Transactions and Rules from `rec-4x` (without it). Both plan columns were measured with 20 rows at once, not the 45 now planned.

| | Today | Steps 1-2 | Full plan |
|---|---|---|---|
| Import preview: first render | 2417 | 553 | 326 |
| Import preview: uncheck a row | 1128 | 112 | 40 |
| Import preview: commit an amount | 1072 | 64 | 32 |
| Import preview: pick a category | 1040 | 88 | 32 |
| Import preview: expand a row | 1120 | 168 | 48 |
| Import preview: filter back to All | 2244 | 665 | 325 |
| Transactions: first render | 1755 | 284 | 95 |
| Transactions: select a row | 1176 | 192 | 156 |
| Transactions: commit an amount | 973 | 40 | 32 |
| Transactions: pick a category | 1004 | 80 | 72 |
| Transactions: clear the search | 554 | 498 | 400 |
| Rules: first render | 1162 | 170 | 77 |
| Rules: commit a keyword | 740 | 380 | 94 |
| Rules: pick a category | 716 | 122 | 64 |
| Rules: switch to By category | 1644 | 256 | 152 |
| Rules: first search letter | 692 | 48 | 48 |
| Rules: open the edit dialog | 1140 | 504 | 400 |
| Rules: open the category filter | 672 | – | 136 |
| Categories: first render | 99 | – | 89 |
| Categories: pick up a drag | 279 | – | under 50 |
| Categories: open a row menu | 208 | – | 56 |

web.dev counts an interaction of 200 ms or less as good and one above 500 ms as poor ([INP](https://web.dev/articles/inp)). With the full plan five steps stay above 200 ms at 4x:

- **The import's first render and its return to All.** This is the deferred commit of the remaining rows. The first rows are on screen before it: 279 ms after the click on Preview instead of 2613 ms, which includes building the preview.
- **Clearing the Transactions search,** which mounts the hidden rows again after the field has already responded.
- **Removing a Rules category filter** (552 ms, 1192 today), for the same reason. Deferring the filter value like the search should fix it (inference).
- **Opening the rule dialog,** where restyling the whole page dominates (see cost centre 6). `content-visibility` on Rules takes it to 160 ms, but at the price of worse scrolling.

Unthrottled, on the test desktop, no step of the full plan blocks for more than 80 ms (the category filter was measured only at 4x).

## Setup

| | |
|---|---|
| Machine | Intel Core i7-14700KF, 32 GB RAM, Windows 11 Pro. A fast desktop, so 4x throttling is the more useful column |
| Browser | Chromium 156 (Playwright, new headless mode), 1440 x 900; a phone check at 390 x 844 |
| Build | Vite production build with React 19.3.1, unless a table says profiling or development |
| Throttling | `Emulation.setCPUThrottlingRate` 4 and 1 |
| Data | Synthetic and deterministic. 300 transactions in one month, or a generated 300-row Millennium CSV through the real parser and wizard; 300 rules; the default category tree (12 expense categories with 75 subcategories, 10 income categories); 2 accounts; 150 transactions in each earlier month for Recurring suggestions |
| Harness | The real `BudgetTransactionsView` (with `StatementImportSheet`) and `BudgetSettingsView`, mounted without the host shell. Only `api/budget/endpoints` is replaced, by in-memory data with a fixed 30 ms read and 60 ms write |
| Repeats | New browser context per run, one warm-up run discarded. Baseline and plan: 10 runs, alone on the machine. Options: 5 runs, with the three list views side by side |

- **Block** is the larger of the interaction's Event Timing duration (input to next paint, [rounded to 8 ms](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceEventTiming)) and its longest task. The longest task matters for work that starts after the paint, such as a refetch.
- The prototype build with every option off stayed within 9% of the untouched code on every step above 250 ms, so option columns are compared with that build (`off`).
- React Compiler is not in play: `babel-plugin-react-compiler` is only an optional peer of `@vitejs/plugin-react` and is not installed (`package-lock.json:6368`), and no Vite config enables it. No `React.memo` exists in `packages/planning/src` or `packages/ui-components/src`.

## Baseline

Block in ms, median [first - third quartile], untouched code.

| Import preview | 4x | Unthrottled | Development build, unthrottled |
|---|---|---|---|
| first render (Settings to Preview) | 2417 [2342-2495] | 385 [381-387] | 1964 [1961-1971] |
| uncheck a row | 1128 [1096-1164] | 200 [200-206] | 736 [728-736] |
| check it again | 1108 [1068-1112] | 200 [192-200] | 712 [712-712] |
| type in the amount field | 48 [48-48] | 8 [0-16] | 16 [16-16] |
| commit an amount (Enter) | 1072 [1028-1130] | 192 [192-198] | 704 [696-704] |
| open a category chip | 128 [122-128] | 24 [24-24] | 48 [48-48] |
| type in the open chip | 88 [88-96] | 20 [16-24] | 24 [24-24] |
| pick a category | 1040 [1026-1080] | 192 [192-192] | 720 [712-720] |
| Tab to the next category | 88 [80-88] | 24 [24-24] | 24 [24-24] |
| expand a row | 1120 [1100-1152] | 200 [200-200] | 728 [712-728] |
| filter: Unselected | 176 [176-184] | 40 [40-40] | 64 [64-64] |
| filter: back to All | 2244 [2160-2284] | 384 [384-384] | 2000 [1992-2024] |
| scroll 8000 px | 63 [59-66] |  |  |

| Transactions | 4x | Unthrottled | Development build, unthrottled |
|---|---|---|---|
| first render (tab switch) | 1755 [1723-1792] | 310 [307-312] | 2144 [2142-2150] |
| select a row (Ctrl + click) | 1176 [1138-1208] | 208 [208-208] | 736 [736-736] |
| select another row | 1056 [1020-1064] | 192 [192-192] | 704 [704-704] |
| type in the amount field | 40 [40-40] | 0 [0-0] | 0 [0-0] |
| commit an amount (Enter) | 973 [945-1012] | 166 [162-168] | 669 [667-670] |
| open a category chip | 152 [144-160] | 32 [32-32] | 56 [56-56] |
| type in the open chip | 72 [72-72] | 16 [16-16] | 24 [24-24] |
| pick a category | 1004 [958-1021] | 165 [163-166] | 680 [678-682] |
| expand a row | 1104 [1066-1122] | 192 [192-192] | 704 [704-712] |
| search: first letter | 165 [161-175] | 16 [16-16] | 485 [475-488] |
| search: second letter | 143 [139-148] | 0 [0-0] | 81 [81-84] |
| search: clear | 554 [542-573] | 91 [89-91] | 1423 [1418-1424] |
| scroll 8000 px | 52 [0-55] |  |  |

| Settings Categories | 4x | Unthrottled | Development build, unthrottled |
|---|---|---|---|
| first render (tab switch) | 99 [94-104] | 0 [0-0] | 121 [120-121] |
| expand one category (10 subcategories) | 72 [66-78] | 16 [16-16] | 64 [64-64] |
| collapse one, all others open | 88 [80-88] | 24 [24-24] | 112 [112-120] |
| expand one, all others open | 88 [88-96] | 24 [18-24] | 128 [128-128] |
| open a row menu | 208 [208-214] | 40 [40-40] | 48 [48-56] |
| drag: pick up | 279 [269-280] | 0 [0-0] | 229 [228-229] |
| drag: 30 moves over 400 px | 59 [54-62] | 0 [0-0] | 0 [0-0] |
| drag: drop and save | 148 [136-160] | 24 [24-24] | 136 [136-144] |
| keyboard reorder: Space | 280 [252-294] | 48 [48-48] | 232 [232-232] |
| keyboard reorder: arrow down | 58 [51-61] | 0 [0-0] | 0 [0-0] |
| keyboard reorder: drop and save | 140 [128-152] | 24 [24-24] | 152 [152-152] |

| Settings Rules | 4x | Unthrottled | Development build, unthrottled |
|---|---|---|---|
| first render (tab switch) | 1162 [1137-1258] | 202 [199-206] | 1445 [1434-1450] |
| type in a keyword | 32 [32-38] | 0 [0-0] | 0 [0-0] |
| commit a keyword (Enter) | 740 [730-752] | 120 [120-120] | 520 [520-528] |
| open a rule's category | 136 [136-144] | 32 [24-32] | 56 [56-56] |
| type in the open picker | 72 [64-72] | 16 [16-16] | 24 [24-24] |
| pick a category | 716 [694-732] | 120 [120-120] | 552 [544-552] |
| switch to By category | 1644 [1594-1678] | 272 [272-278] | 1408 [1408-1416] |
| switch back to List | 1572 [1530-1630] | 256 [256-264] | 1312 [1304-1384] |
| open the edit dialog | 1140 [1106-1172] | 184 [184-184] | 680 [680-680] |
| search: first letter | 692 [674-726] | 112 [112-112] | 552 [536-560] |
| search: second letter | 268 [248-278] | 48 [48-48] | 216 [216-216] |
| search: clear | 1265 [1245-1312] | 208 [208-208] | 1128 [1112-1128] |

| Settings Rules, category filter (5 runs) | 4x |
|---|---|
| open the category filter | 672 [664-672] |
| filter by one category | 160 [160-160] |
| remove that category | 1192 [1168-1192] |

An empty cell or 0 means that no task reached 50 ms and no event took 16 ms to paint.

- Script, style, layout and the option tables are in [`0335-assets/measurements.md`](./0335-assets/measurements.md).
- **Scaling is close to linear:** with 100 rows and 100 rules at 4x, unchecking an import row takes 368 ms and opening Transactions 615 ms.
- **The development column is not a production number.** It shows what `npm run dev` feels like: React's development build in `StrictMode` (`packages/core/src/bootstrap.tsx:70`).
- **Phones are lighter:** at 390 px the row has no inline fields, picker or tooltips. Unchecking an import row takes 280 ms and the first render 738 ms at 4x (full plan: 32 and 180 ms). On Transactions only the first render was measured there (275 ms).
- **Already fast in all four views:** typing in a text field (inputs are uncontrolled, `InlineEdit.tsx`) and opening or searching a chip once it is mounted.
- **Scrolling** has no long task above about 70 ms at 4x. The import sheet draws far fewer frames than Transactions over the same distance (94 against 326) with little script, so painting is the likely cost (inference).

## Cost centres

Share of busy main-thread time by package, from sampled CPU profiles. More packages and steps are in [`0335-assets/profiles.md`](./0335-assets/profiles.md).

| | Import, first render | Import, uncheck a row | Transactions, commit an amount | Rules, first render |
|---|---|---|---|---|
| react-dom + react | 34% | 37% | 37% | 41% |
| react-select, Emotion, Babel helpers | 9% | 17% | 16% | 18% |
| Radix (tooltip, checkbox, slots, presence) | 21% | 11% | 9% | 8% |
| i18next + react-i18next | 8% | 9% | 9% | 11% |
| App code | 18% | 11% | 18% | 6% |
| Garbage collection | 4% | 6% | 4% | 7% |
| Other | 5% | 9% | 7% | 9% |

1. **Whole-list renders (confirmed).**
   - `BudgetTransactionList` creates new callbacks and slot elements for every row on every render (`BudgetTransactionList.tsx:128-165`), so nothing can be skipped.
   - The import wizard holds `rows` and `selected` (`StatementImportSheet.tsx:160-164`), so each change starts at the top.
   - Expanding a row changes state in the list itself (`BudgetTransactionList.tsx:139`) with the same effect.
   - In Transactions the view subscribes to the mutation's `isPending` (`BudgetTransactionsView.tsx:96`). One edit therefore renders on start, on success and after the invalidated query refetches.
   - React Profiler: unchecking an import row costs 164 ms of render time, and an amount commit on Transactions 431 ms over 6 commits. With the full plan they cost 10 and 9 ms (profiling build, unthrottled).
2. **The category picker (confirmed).** The static stand-in alone took about a third off interactions and 44% off the Rules first render. The option list the issue suspected is only part of it: react-select, its Emotion styles and the `Select` wrapper run in full for each closed picker.
3. **Tooltips (confirmed, smaller).** It is the tooltip, not its provider, that costs. Sharing one provider gave 4-9%; not mounting Radix until hover gave 21% on an import checkbox and 26% on a Transactions selection.
4. **`Intl.NumberFormat` per row (confirmed, small).** `TransactionRow.tsx:119` and `:126` and `money.ts:11` build up to three formatters per row per render. Caching them gave 13% in Transactions and about 7% in the import.
5. **`buildMonthLedger`, `resolveTransactionCategory`, `categoryIconOf` (refuted as cost centres).** None is among the 24 largest entries of any profile. `guessCategory` for 300 rows against 300 rules is 1-2%.
6. **Not in the issue:**
   - The preview's first render forces style and layout inside React's commit. Radix `Presence` reads `getComputedStyle` for every checked box (14% of that profile), and the effect that focuses the first category (`ImportPreviewStep.tsx:123`) flushes layout for the whole sheet (7.5%).
   - Every checkbox or row edit recomputes Recurring suggestions over 12 months (`StatementImportSheet.tsx:176`). That is about 3% of the interaction today, and it stays when rows are memoised.
   - **Opening a modal layer restyles the whole page.** Opening the Rules category filter blocks for 672 ms at 4x, of which about 540 ms is style recalculation. Radix sets `pointer-events: none` on `body` for a modal layer (`@radix-ui/react-dismissable-layer`, `dist/index.mjs:113`), an inherited property, so the cost grows with the number of rows on the page (the link between the two is inference). The same filter menu made non-modal took 136 ms.
   - **Editing a rule defeats memoisation for the rules after it.** The edited rule moves to the end of the stored list (`categorizationRules.ts:103`), and TanStack Query's structural sharing compares arrays by index, so every later rule becomes a new object (checked by running `replaceEqualDeep` on such a list). With steps 1 and 2 alone, a keyword commit therefore still takes 380 ms. Comparing rules by `ruleId` and category, or lighter rows (step 3), solves it.

## Options

Block in ms at 4x, one option at a time against the same build (`off`), median of 5.

| Import preview | off | Memo rows | Deferred rest | Static chip | Hover tooltip | Shared provider | Cached formats | content-visibility | Virtualized | React Compiler |
|---|---|---|---|---|---|---|---|---|---|---|
| first render (Settings to Preview) | 2583 | 2945 | 614 | 1943 | 2178 | 2458 | 2493 | 2274 | 345 | 2468 |
| uncheck a row | 1152 | 176 | 1120 | 760 | 912 | 1104 | 1072 | 1056 | 152 | 768 |
| commit an amount (Enter) | 1112 | 104 | 1040 | 688 | 856 | 1048 | 1032 | 1032 | 144 | 720 |
| pick a category | 1136 | 120 | 1056 | 808 | 880 | 1048 | 1000 | 1056 | 144 | 720 |
| expand a row | 1216 | 192 | 1120 | 776 | 944 | 1104 | 1032 | 1016 | 120 | 736 |
| filter: back to All | 2336 | 2792 | 618 | 1768 | 2008 | 2160 | 2112 | 2216 | 280 | 2216 |
| scroll 8000 px | 70 | 103 | 56 | 60 | 80 | 60 | 65 |  | 361 | 57 |

| Transactions | off | Memo rows | Deferred rest | Static chip | Hover tooltip | Shared provider | Cached formats | content-visibility | Virtualized | React Compiler |
|---|---|---|---|---|---|---|---|---|---|---|
| first render (tab switch) | 1865 | 2155 | 275 | 1284 | 1453 | 1757 | 1680 | 1726 | 500 | 1714 |
| select another row | 1088 | 144 | 1032 | 712 | 808 | 1024 | 952 | 1032 | 176 | 696 |
| commit an amount (Enter) | 1038 | 40 | 970 | 654 | 789 | 969 | 896 | 970 | 132 | 618 |
| expand a row | 1200 | 192 | 1080 | 728 | 816 | 1088 | 992 | 1000 | 160 | 760 |
| search: clear | 602 | 608 | 548 | 508 | 582 | 555 | 561 | 423 | 116 | 530 |
| scroll 8000 px | 58 | 71 | 54 | 55 | 61 | 53 | 55 | 54 | 515 | 52 |

| Rules | off | Memo rows | Deferred rest | Static chip | Hover tooltip | Cached formats | content-visibility | React Compiler |
|---|---|---|---|---|---|---|---|---|
| first render (tab switch) | 1230 | 1401 | 172 | 694 | 1035 | 1322 | 1252 | 1238 |
| commit a keyword (Enter) | 760 | 491 | 696 | 384 | 624 | 768 | 736 | 632 |
| pick a category | 728 | 133 | 704 | 352 | 544 | 712 | 672 | 592 |
| switch to By category | 1736 | 1816 | 272 | 1104 | 1488 | 1632 | 1184 | 1560 |
| open the edit dialog | 1200 | 584 | 1136 | 720 | 1024 | 1152 | 816 | 1008 |
| search: first letter | 680 | 56 | 688 | 328 | 488 | 688 | 624 | 576 |

### 1. Row memoisation: step 1

- **Prototype:** `React.memo` around the row. It receives the transaction, the category tree, the account, booleans for selected and expanded, and one stable handlers object. Import-only state (status, checked, recurring) reaches it as a primitive.
- **Gain:** 85% on an import checkbox, 96% on an amount commit. First render gets slightly slower (2583 to 2945 ms).
- **Why it can work:** unchanged transactions keep their identity, in the wizard because `updateRows` returns untouched rows as they are (`StatementImportSheet.tsx:263`), and after a refetch through structural sharing. The issue is right that `memo` on today's props would do nothing; [react.dev](https://react.dev/reference/react/memo) says the same about props that are always different.
- **Cost:** the `renderRowStart`, `renderRowEnd`, `renderRowFooter` and `renderAmountNote` slots of `BudgetTransactionList` need to become components with primitive props.
- **Risk:** a stale row when a value it shows is not among its props. The prototype hit one such bug: Shift + click stopped extending a selection because the row no longer learned that a selection existed. The fix was to read that at click time. No a11y, layout or locator change.

### 2. First rows now, the rest deferred: step 2 (not in the issue)

- **Prototype:** `useDeferredValue(true, false)` in each list. The first render shows 20 rows in the prototype (45 in the plan); React then renders the rest in an [interruptible background render](https://react.dev/reference/react/useDeferredValue). In Rules it is keyed by the view, so List / By category benefits too.
- **Gain:** first render 2583 to 614 ms (import), 1865 to 275 ms (Transactions), 1230 to 172 ms (Rules). Interactions do not change.
- **Cost:** a few lines per list.
- **Risk:** for a moment the page is shorter than its final height, and rows past the first batch are not there yet. Playwright's auto-waiting covers this for single locators. An immediate `count()` would not wait.

#### 45 rows instead of 20

Measured afterwards: block in ms at 4x, median of 5, both limits in the same session. The owner's dev servers were running, so compare the columns with each other, not with the tables above. "First rows" is the time from the click until the first rows are on screen.

| | Steps 1-2, 20 rows | Steps 1-2, 45 rows | Full plan, 20 rows | Full plan, 45 rows |
|---|---|---|---|---|
| Import: first render | 658 | 593 | 400 | 378 |
| Import: first rows | 457 | 701 | 324 | 476 |
| Import: filter back to All | 825 | 615 | 399 | 361 |
| Transactions: first render | 421 | 504 | 108 | 177 |
| Transactions: first rows | 458 | 792 | 253 | 391 |
| Rules: first render | 195 | 321 | 91 | 124 |
| Rules: first rows | 342 | 517 | 221 | 285 |
| Rules: switch to By category | 312 | 440 | 168 | 256 |

The first rows appear 60-150 ms later with the full plan and 175-335 ms later with steps 1-2 alone, still well ahead of today. On a tall screen nothing on the first screen is missing meanwhile. The larger batch makes step 3 (lighter rows) more valuable. Switching Rules to By category goes slightly above 200 ms.

### 3. Static category chip: step 3

- **Prototype:** the closed chip as plain markup with the same classes and a real `<input role="combobox">` with the same accessible name. Focus or a press swaps in the real picker, focused and open if pressed, which then stays mounted.
- **Gain:** 34% on an import checkbox, 44% on the Rules first render. Opening a chip for the first time costs up to about 40 ms more at 4x.
- **Checked in the prototype:** no visible pixel difference in the first screen of Transactions, the import preview and Rules; Tab into the chip and type to search; and the E2E helper's `combobox.fill()` followed by Enter. The import preview's Tab shortcut finds chips by `input[role="combobox"]` (`ImportPreviewStep.tsx:27`), which still matches.
- **Cost and risk:** the closed look exists twice, so a change to `Select` styles must be mirrored; a story that shows both side by side would catch a drift. A test or style that looks for `.react-select__*` in a closed chip would break. A real screen reader was not tested.

### 4. Tooltips mounted on hover: step 3

- **Prototype:** `OverflowTooltip` keeps only pointer handlers and mounts Radix beside the child when a cut-off text has been hovered for 300 ms. The child never moves in the tree, so an input keeps its text and focus.
- **Gain:** see cost centre 3. One shared provider alone is not worth a ticket, though Radix does intend the [provider to wrap the app](https://www.radix-ui.com/primitives/docs/components/tooltip).
- **Risk:** the prototype ignores keyboard focus and does not let the pointer move onto the tooltip. The current component supports both, although a focused inline field is excluded on purpose, so the real change must keep them.

### 5. Virtualization: not recommended

- **Prototype:** TanStack Virtual 3.15.0 over day sections, so headers stay with their rows. 31 rows in the DOM instead of 292.
- **Gain:** as good as the plan for interactions. With light rows the import's first render is 158 ms against 327 ms for the deferred render; on Transactions the deferred render wins (209 against 103 ms).
- **Scroll:** with today's rows, mounting days during a scroll caused 515 ms blocks, far worse than now. With light rows they fall to 60-70 ms.
- **What breaks (checked in the prototype):** a locator for a row in the last day finds nothing, and text off screen is not found by a page search.
- **What else it costs:**
  - The preview's Tab and arrow shortcuts walk the DOM (`ImportPreviewStep.tsx:29-63`), so they would stop at the last mounted row.
  - A screen reader would see only the mounted part of each list.
  - The expanded row and its ring change a section's height, which needs measuring. The sheet's sticky footer is outside the list and is not affected.
  - A new dependency.
- **Revisit** if a list grows well past the sizes measured here, because the deferred commit grows with the row count (inference).

### 6. Derived values out of the render path: small, fold in

Caching formatters gives 13% today and nothing measurable once the rest of the plan is in (see the leave-one-out table). Skip it, or let it ride along with step 1 as a few lines in `money.ts` and `TransactionRow.tsx`. Moving category resolution out of the render is not worth doing.

### 7. `content-visibility: auto`: step 5, import sheet only (not in the issue)

- **Gain:** layout in the import's first render fell from about 230 to 50 ms, and on top of steps 1-3 row interactions fell from about 50-140 to 30-50 ms. Import scrolling got smoother (95th percentile frame 45 to 34 ms).
- **Cost:** on Rules, scrolling got clearly worse: 16 late frames became 56. On Transactions the number of late frames stayed at 16, but fewer frames were drawn. It is not worth it there.
- **Side effect:** each section becomes its own stacking context, which also fixes the bug in ticket 7.
- **Risk:** it adds paint containment, so nothing may overflow a day section. Content stays available to [find-in-page, Tab order and the accessibility tree](https://developer.mozilla.org/en-US/docs/Web/CSS/content-visibility) (source; native find was not tested). Supported in all current browsers since September 2024, and ignored by older ones.

### 8. React Compiler: not the fix here (not in the issue)

Compiling the untouched code took an import checkbox from 1152 to 768 ms and left first renders almost as they were. Rows are created inside a `.map()` callback with new closures, so the compiler reuses work within rows but still renders each one (inference). It affects every package, so it deserves its own decision.

### 9. Deferred search and suggestions: only after step 1

`useDeferredValue` on the Rules search or on the suggestions input did not help alone. It doubled the script work of each import interaction, because an unmemoised list renders twice. [react.dev](https://react.dev/reference/react/useDeferredValue) states that this needs a memoised child. With step 1, the first letter in the Rules search went from 680 to 48 ms.

### Do all the steps earn their place?

The full set with one part left out, at 4x:

| Import preview | Everything | No static chip | No hover tooltip | No cached formats | No content-visibility | Steps 1-2 + content-visibility | Steps 1-2 |
|---|---|---|---|---|---|---|---|
| first render (Settings to Preview) | 365 | 461 | 513 | 351 | 327 | 599 | 553 |
| uncheck a row | 40 | 56 | 56 | 48 | 88 | 64 | 112 |
| expand a row | 48 | 56 | 48 | 48 | 136 | 64 | 168 |
| filter: back to All | 387 | 534 | 576 | 388 | 349 | 710 | 665 |

| Transactions | Everything | No static chip | No hover tooltip | No cached formats | No content-visibility | Steps 1-2 + content-visibility | Steps 1-2 |
|---|---|---|---|---|---|---|---|
| first render (tab switch) | 108 | 177 | 234 | 122 | 103 | 276 | 284 |
| select another row | 56 | 64 | 56 | 56 | 88 | 64 | 120 |
| expand a row | 56 | 72 | 64 | 64 | 136 | 80 | 184 |
| search: clear | 365 | 409 | 357 | 363 | 439 | 395 | 498 |

| Rules | Everything | No static chip | No hover tooltip | No cached formats | No content-visibility | Steps 1-2 + content-visibility | Steps 1-2 |
|---|---|---|---|---|---|---|---|
| first render (tab switch) | 90 | 165 | 122 | 82 | 86 | 191 | 170 |
| commit a keyword (Enter) | 114 | 305 | 186 | 109 | 100 | 387 | 380 |
| switch to By category | 136 | 192 | 176 | 144 | 152 | 232 | 256 |
| open the edit dialog | 160 | 192 | 176 | 168 | 424 | 184 | 504 |

Steps 1 and 2 with `content-visibility` already bring almost everything to 200 ms or less. The chip and the tooltips each take roughly 100-150 ms off the deferred commits and about 70-190 ms off a keyword edit. Cached formatters add nothing measurable.

### Settings Categories

Every row re-renders whenever dnd-kit's context changes, including open subcategory lists. Memoising the row body and the subcategory list took picking up a row from 214 to 62 ms and the keyboard's Space from 280 to 72 ms. A non-modal row menu (`modal={false}`) took opening it from 184 to 64 ms. A non-modal menu no longer blocks page scroll or the first outside click, which changes behaviour slightly. The owner accepted this on 2026-12-16.

## Proposed follow-up tickets

Filed on 2026-12-16 as two issues that touch different files and can run in parallel: #355 (tickets 1, 2, 5 and 7 below) and #356 (tickets 3, 4 and 6).

**1. Budget lists: re-render only the rows that changed**
- *Why:* one checkbox or edit renders 300 rows. This is the largest cost in the import preview, Transactions and Rules.
- *Scope:* memoised `TransactionRow` and a new `RuleRow`, with stable handlers; the import row slots as components with primitive props; rules compared by `ruleId` and category; then `useDeferredValue` for the Rules search, its category filter and the suggestions input.
- *Acceptance:* a unit test that counts renders shows that a checkbox, an amount commit and a row expand render only the affected rows. At 4x with 300 rows each blocks for at most 200 ms. Shift + click ranges, long-press selection and the preview's keyboard shortcuts still work.

**2. Budget lists: show the first rows at once, render the rest after** (after ticket 1)
- *Why:* opening the preview, Transactions or Rules blocks for 1.2-2.4 s at 4x.
- *Scope:* `BudgetTransactionList`, and the Rules list and grouped view. The first batch is 45 rows, enough to fill a tall screen.
- *Acceptance:* the first rows appear without waiting for the rest, and every row ends up in the DOM. The first category still gets focus in the preview. The Budget E2E specs pass.

**3. Category picker and tooltips: light until used**
- *Why:* a closed react-select and three to four Radix tooltips per row are most of what is left of the first render.
- *Scope:* `CategoryPicker` (inline and field variants, with a story that shows both states side by side) and `OverflowTooltip`.
- *Acceptance:* no visual difference; same role, name and keyboard behaviour; `combobox.fill()` still works. The tooltip opens on hover and on keyboard focus only when the text is cut off, stays open while the pointer is on it, and closes on Escape. An inline field keeps its text and focus. Checked once with a screen reader.

**4. Settings and filters: cheaper menus and drags**
- *Scope:* `modal={false}` for `FilterMenu` and the category row menu (the owner accepted that the page stays scrollable behind an open menu); memoised row bodies and subcategory lists in `CategoryTreeCard`.
- *Acceptance:* at 4x, opening the Rules filter with 300 rules blocks for at most 200 ms, and picking up or dropping a category with every category open for at most 100 ms. Announcements and keyboard reorder are unchanged.

**5. Import preview: `content-visibility` on day sections** (last, only if the sheet still feels heavy)
- *Scope:* CSS on the sheet's day sections with a realistic intrinsic size (rows there are 59 px).
- *Acceptance:* no clipped focus rings or expanded-row ring. Ctrl + F finds an off-screen row in Chrome, Firefox and Safari.

**6. Transactions: show a category change at once**
- *Why:* unlike Rules and Categories, `useUpdateBudgetTransactionsMutation` has no `onMutate`, so a picked category appears only after the write and a refetch. On a slow connection that wait may matter more than any render cost. Its real length was not measured.
- *Acceptance:* the chip shows the new category immediately and rolls back on an error.

**7. Bug: category names show through the import sheet's footer**
- *Why:* visible in the screenshots of today's code. `valueLabel` has `z-10` (`CategoryPicker.styles.ts:8`) and the sticky footer has no z-index (`ImportPreviewStep.styles.ts:27`).
- *Acceptance:* nothing from a row is visible on the footer while scrolling.

## Acceptance criteria of #335

- **Baseline numbers for all four views:** met, including the Rules search and category filter.
- **Cost centres with evidence:** met as summarised profiles by package, React Profiler numbers and raw medians. The raw traces were left out because of their size.
- **Each option with gain, cost and risk:** met, with two gaps: no screen reader was used, and the E2E suite was not run.
- **Recommended plan and follow-up tickets:** met; the tickets are text only.

## Limits

- **The harness is not the deployed app.** The host shell, Module Federation, Firestore, decryption and Sentry are missing. Render costs should carry over; waiting for reads and writes is not covered at all.
- **4x throttling is not a real device.** It scales CPU time on a fast desktop.
- **Native Ctrl + F could not be driven.** `window.find()` was used instead. It does not find skipped `content-visibility` content, although the specification says the browser's own search must.
- **The owner's dev servers ran on the same machine.** The quartiles are narrow, so the effect looks small.
- **Tests:** the 136 unit specs of the affected components and views pass with the prototype on and off. The Playwright suite was not run, because its ports were in use by the owner's servers. The locator claims come from a small script that uses the same locators.
- **The shared `TooltipProvider` was measured only in the two transaction lists,** not in Rules.

## Reproduce

[`0335-assets/measure.mjs`](./0335-assets/measure.mjs) drives the steps and collects the numbers. [`0335-assets/harness.md`](./0335-assets/harness.md) holds the other harness files and the commands. The prototype is [`0335-assets/prototype.patch`](./0335-assets/prototype.patch), with each option switched by `?v=memo,defer,picker,...`. It is measurement code, not a starting point for the tickets.
