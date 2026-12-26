# Flaner

Flaner is a personal organiser for friends and small groups. It covers the social graph (friends, groups), planning (Scheduler events, split groups) and tools (the Spooler). It is one context; the micro-frontends are a delivery split, not separate domains.

## People

**User**:
A person with a Flaner account, identified by a stable id.
_Avoid_: account, member (outside a group)

**Profile**:
The public face of a user that other users can see: username and avatar.
_Avoid_: user document, settings

**Username**:
A user's unique, case-insensitive handle, shown everywhere instead of a real name.
_Avoid_: name, display name, nickname

**Preferences**:
A user's private app choices: language and dark mode.
_Avoid_: settings (Settings is the screen where preferences and the profile are edited)

**Unverified email**:
An account whose email address has not been confirmed yet; it cannot use the app until it is.

## Friends

**Friend**:
A user with whom you share a mutual friendship.

**Friendship**:
The mutual link between two friends; it exists for both of them or for neither.

**Friend request**:
An offer of friendship from one user to another, waiting to be accepted or rejected. From your side it is either **outgoing** (you sent it) or **incoming** (you received it).
_Avoid_: invitation (that word is reserved for groups and shared accounts)

**Relationship status**:
How you relate to another user: none, friend, outgoing request, incoming request, or yourself.

## Groups

**Group**:
A named circle of users that can be invited to things together. A group is **public** (others can find it and ask to join) or **private** (members only).
_Avoid_: community, team; never use "group" alone for a split group

**Member**:
A user who belongs to a group, holding exactly one role in it.
_Avoid_: participant (that word is for events and split groups)

**Role**:
A member's rank in a group: owner, admin, moderator or member. Each group has exactly one owner.

**Role priority**:
The order of roles (owner > admin > moderator > member). You can only manage members, and assign roles, below your own.

**Permission**:
Something a role may do in a group: edit the group, manage members, manage join requests, invite members. The owner has every permission; the others' permissions can be changed per group.

**Requires approval**:
A group setting: joining needs a join request accepted by someone with permission, instead of joining directly.

**Group invitation**:
An offer from a member to another user to join the group, waiting to be accepted or rejected.
_Avoid_: request

**Join request**:
A user's request to join a group that requires approval, waiting for a member with permission to accept or reject it.
_Avoid_: group request, request (alone)

**Accept / Reject**:
The two answers to a friend request, a group invitation, a join request or an account invitation.
_Avoid_: decline, answer, resolve

**Ownership transfer**:
The owner hands ownership to another member and becomes an admin.

## Notifications

**Notification**:
A message in a user's inbox about something another user did that concerns them (a request, an invitation, an event change, a settlement).

**Sender**:
The user whose action caused a notification.

**Source notification**:
A notification tied to an open request or invitation; it disappears when that request or invitation is accepted or rejected.

**Push**:
A notification shown by the phone's system, also while Flaner is closed. It is a copy of one from the inbox, never a separate message.
_Avoid_: push notification (in prose), alert

**Connected**:
Two users who are friends or belong to a common group. Only connected users' notifications are sent as a push; a pending friend request is the one exception.

## Start

**Start**:
The first screen after signing in, and its place in the menu. It shows the user's dashboard.
_Avoid_: home, dashboard (that is what Start shows)

**Dashboard**:
One user's own arrangement of widgets, shown on Start.

**Default dashboard**:
The arrangement Flaner prepares for everyone who has not saved their own. Which one a user sees depends on when their account was created, so a new release never changes it for them.

**Widget**:
A block on the dashboard that shows one view of an app, or, like "Waiting for you", gathers something from several apps.
_Avoid_: tile, card, panel

**Withdrawn widget**:
A widget taken out of Flaner for good. It disappears from every dashboard, unlike an **unknown widget**, which comes from a newer version than the one running and is kept, unseen, until that version is there.

**Announcement**:
One line on Start that names the widgets added since the user's account was created. Dismissing it, or opening edit mode, hides it for good on all devices.
_Avoid_: notification, news

**Size variant**:
One of a widget's forms: small, medium or large. The number of columns the widget takes picks it; the height only decides how much of the content fits. On a phone there is no medium.

**Quick action**:
A button in the strip above the widgets on Start that starts one activity at once, such as adding an expense. The user picks which ones are shown and in what order.
_Avoid_: shortcut, widget (the strip is not one)

**Waiting item**:
Something another person cannot move on from until the user responds: a friend request, a group or account invitation, a join request, an event to vote on or to finalize, a settlement to confirm. It stays until it is dealt with, whether or not its notification was read. The "Waiting for you" widget (PL: Czeka na Ciebie) gathers them.
_Avoid_: notification (that says what happened), task, to-do

## Scheduler

**Scheduler**:
The planning tool for finding a date that suits everyone.

**Event**:
A plan made in the Scheduler: a name, its creator, its participants and the proposed slots they vote on.
_Avoid_: scheduler event (in prose), poll, meeting

**Participant**:
A user taking part in an event or a split group. A group can be added as participants, which adds its members.
_Avoid_: member (that word is for groups), attendee

**Slot**:
One proposed date or date range for an event.
_Avoid_: proposed date, option, date

**Vote**:
A participant's answer for one slot: yes, maybe or no. A participant **has voted** on an event when they have a vote on every slot that has not passed, so slots added later make them vote again.
_Avoid_: response, availability (the grid of all votes is the **availability grid**)

**Score**:
A slot's rating computed from its votes, used to rank slots from best to worst.
_Avoid_: points, match (the match percentage is the share of participants who can make it)

**Finalize**:
The event creator picks one slot as the event's date; voting stops. A finalized event keeps its slots and voting deadline; the creator can change only its name and description, and participants can still leave it.

**Winning slot**:
The slot picked when an event is finalized. It is chosen by the creator and is not necessarily the top-ranked slot.
_Avoid_: winner, finalized date, top-voted slot

**Reopen**:
Undoing a finalize so that voting continues. Slots that have already passed are dropped with their votes; all other votes stay.
_Avoid_: unfinalize

## Splits

**Split group**:
A shared ledger in which participants record who paid what and who owes whom.
_Avoid_: group (alone), split, expense group

**Former participant**:
Someone who left a split group but still appears in its history.

**Expense**:
A payment made by one participant on behalf of some or all participants of a split group.

**Payer**:
The participant who paid an expense, or who pays a settlement.
_Avoid_: paid by, sender

**Share**:
The part of an expense that one participant owes, split either **equally** or by **exact** amounts.
_Avoid_: split (for this meaning)

**Settlement**:
A repayment from one participant (payer) to another (**receiver**). It is **pending** until the receiver confirms it, then **confirmed**; only confirmed settlements change balances.
_Avoid_: payment, repayment, transfer

**Balance**:
How much a participant is owed (positive) or owes (negative) in one currency within a split group.

**Debt**:
An amount one participant owes another. Debts are shown **pairwise** (exactly between each pair) or **simplified** (the fewest transfers that settle everyone).

**Settled**:
A split group in which nobody owes anybody.

**Currency conversion**:
Changing a split group's currency, recalculating all amounts at historical exchange rates while keeping the originals.

## Spooler

**Spooler**:
The tool for tracking 3D-printer filament spools and how much of each is left. It is the only tool in the Tools area.
_Avoid_: tools (when you mean the Spooler)

**Spool**:
One physical roll of filament, with its starting weight and the weight left.
_Avoid_: roll, reel

**Running low**:
A spool that is not finished and has less than 20% of its starting weight left.
_Avoid_: almost empty, low stock

**Finished spool**:
A spool with nothing left, or one the user marked as finished.
_Avoid_: empty spool

**Template**:
A reusable filament description (material, filament type, colour, default weight) from which spools are created.
_Avoid_: filament template (in prose), preset

**Print**:
One recorded print job and the filament it used on a spool.
_Avoid_: consumption, usage record

**Usage**:
The grams of filament a print took: the model's weight plus the startup waste.
_Avoid_: consumption

**Startup waste**:
Grams of filament lost at the start of every print (purge and prime), set once per user.
_Avoid_: start waste

**Carryover**:
The part of a print's usage that did not fit on a spool that ran out, moved onto its replacement spool.

**Clone**:
Creating a new spool from a finished one, with the same filament.

**Material / Filament type / Colour**:
The three levels that describe a filament, e.g. PLA / Basic / Jade White.
_Avoid_: type (alone, in prose)

**Filament catalog**:
The built-in list of known materials, filament types and colours.

**Custom (material, filament type, colour)**:
An entry the user added because it is not in the filament catalog.
_Avoid_: lookup (in prose; it is the storage word)

## Budget

**Transaction**:
One money movement of a single user, imported from a bank statement file or entered by hand: a date, an amount and who it was with.
_Avoid_: expense (that word is for split groups), payment, operation

**Recurring transaction**:
Something the user expects to pay or receive on a regular interval (a subscription, a bill, rent, a loan instalment, a salary), with a repeat rule and a next due date. It is created from a transaction, which becomes its first occurrence; every later transaction matched to it is another occurrence. Deleting one of those transactions does not end it.
_Avoid_: recurring payment, recurring expense, subscription (as the general term)

**Account**:
A place a user's money sits (a bank account, a cash wallet); every transaction belongs to exactly one account. All accounts feed one shared transaction list. An account has a default currency, but may hold transactions in several currencies.
_Avoid_: wallet, bank account (as the general term)

**Shared account**:
An account its Account owner has opened to friends by inviting them; up to six account members see and edit all of its transactions and recurring transactions, while each member keeps their own categories, confirmations, exclusions and hidden setting for it. Any account, the main one included, can become shared; once every Co-owner has left, it is an ordinary account again.
_Avoid_: joint account, household account, shared budget

**Account member**:
A user with access to a shared account: its Account owner or a Co-owner. An account has at most six. Every member sees the account's whole history, including what happened before they joined. A member who leaves or is removed keeps nothing: the account and its transactions disappear from their Budget, and their own categorizations of its transactions are erased.
_Avoid_: member (that word is for groups), participant (that word is for events and split groups)

**Account owner**:
The one account member who manages a shared account: invites and removes others, renames it, changes its currency, deletes it and can hand ownership to a Co-owner, becoming a Co-owner. It is the account's creator until ownership is handed over.
_Avoid_: admin, creator (once ownership can move)

**Co-owner**:
An account member who is not the Account owner (PL: współwłaściciel). Has full access to the account's transactions, but does not manage the account itself; can leave it at any time.
_Avoid_: member, guest, viewer

**Account invitation**:
An offer from an Account owner to a friend to become a Co-owner of a shared account, waiting to be accepted or rejected (PL: zaproszenie do konta).
_Avoid_: share request, group invitation

**Hidden account**:
An account whose transactions are left out of the transaction list, summaries, the budget and charts. It is not offered in the Accounts filter either; to see its transactions again, the user unhides it. The main account cannot be hidden. Hiding a shared account hides it only for the account member who hid it.
_Avoid_: archived account, inactive account

**Main account**:
The account preselected for every new or imported transaction; a user creates it before anything else. Each user picks their own, and it may be a shared account.
_Avoid_: default account, primary account

**Category / Subcategory**:
The two-level tree a transaction is classified by, e.g. Food / Groceries. Expenses and income have separate trees; each user owns and edits their own copy, seeded from the default list. A shared account has no tree of its own: each account member classifies its transactions in their own tree, so the same transaction can sit in different categories for different members.
_Avoid_: tag (a separate, unrelated concept), type

**Main currency**:
The one currency a user's budget and reports are shown in; a transaction in another currency keeps its original amount and also carries the amount converted at the rate of its date. All account members of a shared account have the same main currency.
_Avoid_: base currency, default currency

**Split-off**:
A sub-transaction carved out of a transaction: it takes part of the amount and has its own subcategory and note, while the transaction keeps its own category and the rest (Media Expert 500, split off "headphones" 250, Media Expert keeps 250). Removing a split-off returns its amount to the transaction.
_Avoid_: transaction part, part, split (that word is for split groups), share, line

**Excluded transaction**:
A transaction left out of summaries, the budget and charts. It is hidden from the transaction list unless the user asks to see excluded transactions, so the exclusion can be undone. A single split-off can be excluded too; it stays visible, greyed out, under its transaction. On a shared account each account member excludes for themselves, except for the exclusions a linked refund makes, which apply to everyone. A recurring transaction can be excluded too (e.g. a monthly transfer to savings): its occurrences no longer count in the Planner, and every transaction matched to it, before or after, becomes excluded. Including it again leaves those transactions excluded.
_Avoid_: irrelevant, hidden, ignored

**Unconfirmed transaction**:
A transaction whose category was guessed by a categorization rule, or that has no category (none yet, or its category was deleted). It becomes confirmed once the user sets or approves its category. On a shared account each account member confirms it separately.
_Avoid_: pending, unverified

**Categorization rule**:
A user's learned link from a counterparty to a category or subcategory, learned whenever the user sets or changes a transaction's category. It recognizes the counterparty by their bank account number, or else by one or more keywords that must all start a word in the payee; it may also require keywords that must all start a word in the description (what the transaction was for). When several rules match, the most specific wins: one with the account number first, then one with more keywords, then one with longer keywords, then the most recently learned or edited. A category change that disagrees with the matching rule adds a more specific rule instead of overwriting it. It guesses categories only for new transactions, which stay unconfirmed.
_Avoid_: auto-category, filter, mapping

**Linked refund**:
An incoming transaction tied to the expense it refunds. The refund's amount is split off from the expense as an excluded split-off and the refund itself becomes excluded, so the expense costs less and the refund never counts as income. A refund may cover the whole expense (or the whole split-off it is linked to), and may be dated before it, e.g. when someone pays their share in advance. Of an income already split, only what is left of it is the refund; its other parts still count. On a shared account, the expense and its refund must both be on that account.
_Avoid_: return, chargeback, reimbursement

**Import template**:
A user's saved description of a bank statement file Flaner does not recognize by itself: which column holds the date, amount, payee and description (and, in a file with several accounts, the account number), and how dates and amounts are written. Once saved, the same kind of file is recognized automatically on the next import.
_Avoid_: preset, mapping profile, bank format

**Planner**:
The part of the Budget where a user plans a calendar month: the limits per category and how the month's transactions measure up against them.
_Avoid_: Planning (the whole area that holds the Scheduler, Splits and the Budget), Scheduler, budget (as the name of this part)

**Limit**:
The most a user plans to spend in one expense category or subcategory in one calendar month. A category and its subcategories each have their own limit or none, independently. A subcategory without a limit is outside the plan even when its category has one. Money left unspent never carries over to the next month, and neither does overspending.
_Avoid_: budget (as a single amount), cap, allowance

**Outside the plan**:
The Planner group of every expense category or subcategory that has spending (or recurring occurrences) in the month but no limit of its own, plus uncategorized spending. Adding a limit moves it into the plan.
_Avoid_: unplanned, unbudgeted, other

**Planned income**:
The income a user expects in one income category or subcategory in one calendar month. Only stored: plans saved before the Planner became about spending keep it, and the Planner neither shows nor sets it.
_Avoid_: income limit, income target

**Recurring occurrence**:
One expected appearance of a recurring transaction in a given month, derived from its repeat rule. It is paid once a real transaction is matched to it; until then it is upcoming, and overdue after its due date. On a shared account each account member's matches follow their own categories: a transaction another member adds is matched for them the next time their Budget opens.
_Avoid_: instalment, scheduled transaction, planned payment

**Recurring suggestion**:
A group of past transactions with the same account, type and counterparty that repeat at a regular interval, from which the app guesses a repeat rule. It is not a recurring transaction until the user confirms it; a dismissed suggestion never comes back.
_Avoid_: detected recurring, recurring candidate

**Budget passphrase**:
A second secret, separate from the Flaner login, that unlocks a user's Budget data. Flaner never stores or sees it, so it cannot be reset by email.
_Avoid_: budget password, PIN, master password

**Recovery key**:
A long random code shown once when the budget passphrase is set, kept by the user. It unlocks the Budget when the passphrase is forgotten; losing both leaves only resetting the Budget.
_Avoid_: backup code, recovery phrase

**Remembered device**:
A browser where the user ticked "Remember this device" while unlocking (it is off by default): it keeps a copy of the key that cannot be read out, so the Budget opens there without the passphrase. It stops being remembered when the user locks the budget, signs out, or when the budget was reset elsewhere.
_Avoid_: trusted device, saved login

**Lock budget**:
Closing the Budget in every open Flaner tab of this browser and making this device forget its remembered key, so the Budget asks for the passphrase again. Nothing is deleted.
_Avoid_: log out, sign out

**Hide amounts**:
Replacing the amounts in all Budget widgets on Start with dots, on this device only, until the user shows them again. It guards against a glance and does not lock the Budget.
_Avoid_: lock (that needs the passphrase to undo), hidden account, excluded transaction

**Safety code**:
A 20-digit code that two friends can compare (in person or on a call) to be sure the Budget shares an account with the real friend and not someone posing as them. It is the same on both sides and belongs to the pair; comparing it is optional.
_Avoid_: fingerprint, safety number, verification code

**Key change warning**:
The warning a user sees when sharing an account with a friend whose budget identity changed since the user last shared with them (normally because the friend reset their budget). Sharing is blocked until the user confirms the change, ideally after comparing the safety code.
_Avoid_: key mismatch, identity alert

**Reset budget**:
Deleting every budget document of the user, confirmed by typing RESET / RESETUJ, after which the Budget starts with onboarding again. The only way out when both the passphrase and the recovery key are lost. Shared accounts survive it: the user leaves each one, an Account owner first handing ownership to the Co-owner who joined earliest, and their pending account invitations are dropped.
_Avoid_: delete budget, wipe, clear data
