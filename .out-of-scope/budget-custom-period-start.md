# Custom start day of the budget period

The Budget always works on calendar months. A user cannot start the budget month on a chosen day (for example payday) instead of the 1st.

## Why this is out of scope

The calendar month is built into every layer of the Budget, not just the view:

- **Storage.** Transactions are packed per account and calendar month in `budget_months/{accountId}_{YYYY-MM}` (ADR 0002). A period from the 25th to the 24th would span two documents, so every view, import and move between months would have to read and write across them.
- **Plans.** `budget_plans/{uid}_{YYYY-MM}` holds one plan per calendar month, and the glossary defines a *Limit* and *Planned income* per calendar month.
- **Counting.** `packages/planning/src/utils/monthLedger` counts transactions "dated in the month", and Transactions, the Planner and Summary share it so their numbers match.

A custom start day would also force decisions on how a period is named, what happens to short months, how history is treated when the start day changes, and how recurring matching, the month-by-month chart and the import result behave. All that complexity buys little: the user sees where the salary lands in the month anyway, and limits never roll over, so the plan does not depend on when the period starts.

## Prior requests

- #147: "Budget app: custom start day of the budget period"
