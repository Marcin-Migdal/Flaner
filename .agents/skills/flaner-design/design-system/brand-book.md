Flaner is a personal planning app for friends and small groups: plan events and vote on dates, split shared expenses, keep shopping lists, manage friends and groups, and a few maker tools (3D-printer filament spooler). It is a mobile-first PWA used on phones as much as on desktops, in Polish and English, in a light and a dark theme. The UI is calm, dense enough for everyday lists, with one warm amber accent.

> Source of truth is the code: tokens in `packages/ui-components/src/theme/theme.css`, components in `@flaner/ui-components`. Design only with what this system lists; anything new (a token, a component) is a proposal, called out as such.

## Content fundamentals

- Every string exists in **Polish and English**; design with both lengths in mind (Polish runs ~20–30% longer). Never bake text into images.
- Address the user directly (“You have no friends yet.”, PL “Ty”). Short, plain verbs on buttons: “Accept”, “Decline”, “Invite”, “Remove”.
- English labels in use are Title Case for navigation, tabs and dialog titles (“My Friends”, “Find Friends”, “Friend Invitations”, “Danger Zone”) and sentence case for descriptions and messages (“Manage sent and received friend requests here.”).
- Destructive confirmations name the action and ask plainly: title “Remove Member”, body “Are you sure you want to remove this user from the group?”, confirm “Yes, remove”, cancel “Cancel”.
- Empty states state the fact and, where possible, offer the next action (“No sent invitations.” + an action button).
- Meta is lowercase and short: “added 07.11.2026”, “12 members”.
- No emoji in UI copy. No exclamation marks except success toasts.

## Visual foundations

### Colour
- Neutral first. Pages sit on `background` (warm off-white in light, near-black in dark); content sits on `card` (white / dark grey) or in `surface-subtle` sections. Text is `foreground`; secondary text is `muted-foreground`.
- **Brand amber** (`brand`, #edad5e) is the one accent. Use it as a fill for the primary call to action (`Button variant=brand`), active states, count badges and highlights — always with `brand-foreground` (ink) on it, never white. For amber text or icons on a neutral surface use `brand-text`. For a tinted background (icon tiles, selected row) use `brand-subtle`.
- Status colours carry meaning only: `success` (done / yes), `warning` (pending / maybe), `danger` (error / destructive / no), `info`. Each has a solid fill + `-foreground`, a `-subtle` tint with `-text` on it. Status is never colour alone: pair it with an icon or a word.
- `on-media` (white) and `scrim` (black) are fixed in both themes: text on photos / user-chosen colours, and modal backdrops (`scrim` at 40%).
- Data-viz uses `chart-1`…`chart-8` in order, `chart-muted` for a remainder ("Others"); balances use `chart-positive` / `chart-negative`.
- Domain sets (`vote-*`, `medal-*`, `event-*`) belong to their screens (planning, scheduler) only.
- **Dialogs and sheets** sit on the page `background` in the light theme (`popover` in dark); everything inside that could blend into it is white: form fields (`card` fill), cards, lists, choice tiles, fact boxes (`card` + `border`, never `muted` / `surface-subtle` / `secondary` boxes). Menus, popovers, select lists and tooltips stay white.
- **Counters** of things waiting for the user (invitations, join requests, payments to confirm, unread in a list) are red: `Badge variant=solid-danger shape=count`. The notifications counter is the exception and stays `brand`.
- **Selected chip / filter**: `brand-subtle` fill with a `brand` border, never `surface-inverse`.
- Design every screen in **both themes**. Light mode separates surfaces by tone and borders (`border`), dark mode by lighter alpha fills (`surface-subtle` = white at 5%).

### Type
- One family: **Geist Variable** (`--font-sans`). Weights 400 / 500 / 600 / 700; 900 only for the page title.
- Type styles are named `type-<size>` and map 1:1 to Tailwind's `text-<size>`. Default UI text is `text-sm` (14/20). Helper text `text-xs`; meta and badges `text-2xs`; counters `text-3xs`. `text-4xs` / `text-5xs` exist only for dense calendar grids.
- Page title: `type-page-title` — `text-2xl` on phones, `text-3xl` from `sm`, font-black, tight tracking. Section / card titles `text-lg` semibold. Dialog and sheet titles `text-base` medium.
- Numbers in counters and money use tabular figures.

### Spacing & layout
- Tailwind 4px scale (`space-4` = 16px). Page root: `max-w-screen-2xl mx-auto p-4 sm:p-6`, sections separated by `space-6` (`gap-4 sm:gap-6`). Narrow single-column views (Friends, Settings) use `max-w-4xl`.
- **Mobile-first**: design the 360–430px phone first, then `sm` / `md` (two-column grids), then `desktop` (1080px: side panels become columns). One layout that reflows — never a separate mobile screen.
- App shell: collapsible left sidebar. Home and Shopping stand alone at the top; every app is listed directly under its section (Planning, Community, Tools), and a section name folds it (saved on the profile; a folded section holding the current page is marked). Only the current page is highlighted; the Budget lists its own pages only while the user is in it. Sections have no page of their own. Collapsed to icons, a line separates the sections and names show in tooltips. The footer (notifications with the unread count, then the account) is always visible; only the list scrolls. On phones the same menu slides in from the side behind a menu button, with a close button; no bottom navigation bar.
- Touch targets ≥ 40px tall on phones (inputs `h-10`).

### Shape, elevation, motion
- Radius: inputs and buttons `radius-lg` (10px); list rows and icon tiles `radius-xl`; cards and empty states `radius-2xl`; sheets and dialogs `radius-3xl`; pills, avatars, count badges `radius-full`.
- Elevation is subtle: cards `shadow-raised`, popovers / hovered interactive cards `shadow-overlay`, dialogs `shadow-modal`. No coloured shadows except `shadow-glow-*` highlights.
- Borders are 1px `border`; inside subtle sections `border-subtle`. Dashed `border` = an empty drop / empty-state area.
- Motion is short: 150ms hovers and toggles, 200ms popovers and tabs, 300ms sheets and dialogs, `ease-standard`. Respect reduced motion. No decorative animation.

### States
- Hover: `surface-hover` on rows and ghost buttons; solid fills go to 90% (`hover:bg-brand/90`); interactive cards lift to `shadow-overlay` with a `brand` border at 40%.
- Focus: always visible, `ring-2` in `ring`.
- Disabled: 50% opacity, no pointer.
- Loading: `Skeleton` shapes the size of the content for data; a spinner inside the button for an action. Never a blank screen.
- Error: `Alert` for a block, `EmptyState` `size="compact"` with "Try again" inside a widget on Start, `FieldError` under a field, toast for background failures.
- Empty: `EmptyState` (icon tile + title + one sentence + optional action).

## Components (`@flaner/ui-components`)

Use these before inventing anything. Names are the real component names.

| Need | Component | Notes |
|---|---|---|
| View title | `PageHeader` | `icon` in a `brand-subtle` tile, `title`, optional `description`, `actions` on the right, optional `back` link above |
| Panel / surface | `Card` (+ `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter`) | `variant` default / subtle / interactive; `padding` none / sm / md |
| Row in a list | `ListItem` | `leading` (avatar / icon), `title`, `description`, `trailing` actions (`Button isBusy` for the pending one, the other disabled); `variant` card / plain; `interactive` |
| Nothing to show | `EmptyState` | `icon`, `title`, `description`, `action`; `variant` plain / card; `size` sm / md / compact (every message inside a widget on Start: bare icon, one sentence, at most one `outline` button) |
| Loading | `Skeleton` | same size as the content |
| Status / counter | `Badge` | `variant` neutral / outline / brand / success / warning / danger / info / solid / solid-danger; `shape` pill / tag / count |
| Actions | `Button` | `variant` brand (default, the main action — there are no black buttons) / outline / secondary / ghost / destructive / link; `size` xs–xl, icon sizes; `isBusy` spinner. "Cancel" in a dialog is always `outline` |
| Sections of one view | `Tabs` (`TabsList`, `TabsTrigger`, `TabsContent`) | strong segmented look: the list on `surface-strong`, the active tab white; full width on phones |
| Secondary panel / collection | `Sheet` | members, invitations, filters on mobile. A bottom sheet on a phone is at least 60% of the screen high (at most the screen minus 40px); with tabs it has a fixed height (70%), so switching them does not resize it |
| Side panel layout | `SidePanel` | inside `Sheet` (caller keeps `SheetTrigger`): `title`, `description`, scrollable body; invitations, requests |
| Short focused task | `Dialog` | create, edit, settle up. `DialogHeader` has a line under it and holds the close button, `DialogFooter` has a line above it (without a body between them only one line is drawn); both stay visible while the body scrolls. On a phone every dialog is a bottom sheet as tall as its content (at most the screen minus 40px; a fixed 70% when tabs swap its content), buttons side by side on the right; centred on desktop. The title names the action and matches the main button ("Add …" / "Create …", never "New …") |
| Invitations and requests | `InvitationList` + `InvitationRow` (+ `InvitationActions`) | **every** invitation or request in Flaner, including new kinds: a strip with what is waiting and how many, "Accept all" from two rows (after a confirmation); rows with an avatar or a group / app tile, name, one meta line, ✕ then ✓ (`kind` respond), only ✕ (`sent`), or "Check" that opens the details (`review`, no "Accept all"); `busy` spins the pressed button and disables the other. In a dashboard widget the rows stand without the strip: `layout` compact, or stacked (actions under the text) when the widget is narrower than 300px; `link` opens the details, `amount` is never clipped, `reviewLabel` names the one button ("Vote") |
| Clipped text | `OverflowTooltip` | wraps a truncating element: the full text in a tooltip only while it is cut off, or shortened by the caller (`isShortened`) (hover, keyboard focus, tap) |
| Destructive confirm | `ConfirmationPopup` | `variant` destructive |
| Menus | `DropdownMenu`, `Popover`, `Tooltip` | |
| Person | `Avatar` | `name` + `src`: photo, else two-letter initials worked out by the avatar (`??` when empty); without a photo always the brand fallback (`variant=brand`, the default) — initials on the brand gradient (`brand` → `brand-dark`) in `brand-foreground`; `neutral` only for a fallback that carries its own colour (votes); `children` replace the initials (icon); `singleLetterInitial` for dense avatars (grids, vote stacks) |
| Filter a list by one of a few kinds | `FilterChips` | above the list; `options` with a `label` and an optional `count` ("Events (4)"), "All" is the first of them; the chosen one on `brand-subtle` with a `brand` border; the chips wrap, 40px high on phones and 32px from `sm`. Leave out kinds with nothing in them, and the whole filter when one kind is left |
| Search | `SearchBar`, `IconTextField` | the **one** search field of the app (filters and search-with-results too): leading icon with no line after it, clear button; collapsible to an icon or `alwaysOpen`. Never an `Input` with a search icon |
| Forms | `TextField`, `TextArea`, `Select`, `DatePicker`, `MoneyInput`, `Switch`, `Checkbox`, `ColorPickerField`, `Field` (+ `Form*` variants bound to react-hook-form) | label above, helper / error below (`Field`, `FieldLabel`, `FieldError`) |
| Photo | `ImagePicker` (+ `FormImagePicker`) | `variant` boxes (default, desktop: preview + drop zone) / profile (a person's own photo: round avatar with the caller's name and e-mail beside it, `outline` "Add photo" / "Change photo", crop and delete next to it, the whole row is the drop target; on a phone the button goes full width under the avatar) / row (phones: 64px tile with the photo or a `fallback` such as the initials, title and formats, an `outline` "Choose" button; with a photo "Change", crop and delete go under the title) |
| List of keywords | `KeywordListField` (+ `FormKeywordListField`) | chips in a bordered box: click one to edit it, × removes it, an outline "+" opens an inline field; `normalize` cleans typed text (an empty result is rejected), `help` adds a `HelpTooltip`, dashed border with `emptyText` while empty |
| Explain a field | `HelpTooltip` | ghost "?" right after a label; `label` names the button, `text` is the tooltip. For how something works, never for errors or required steps |
| Multi-step flow | `Stepper` | `steps`, `currentStep` |
| Chart frame | `ChartContainer` | title + legend in `chart-*` colours; chart inside |
| Charts | `DonutChart`, `BarChart`, `RankedList` | go inside `ChartContainer`; donut drills down by id, bars highlight one group |
| Calendar | `BigCalendar`, `Calendar` | planning only |
| Plan progress | `PlanProgressBar` | amount vs its plan (spent vs limit, received vs planned income) as a `meter`; fill in the category's `chart-N` colour, `danger` above the target (`overTone="none"` for income); `size` default / sm (subcategory lines); caller passes the label and spoken value |
| Passphrase strength | `PassphraseStrength` | four-segment meter under a passphrase field (`strength` 0–4 + `label` computed by the caller): weak `danger`, fair `warning`, strong `success` |
| Navigation icon | `NavIcon` | Lucide icon by its route-handle name (sidebar); not for content icons |
| Feedback | `Alert`, `Toaster` | |
| Signed-in user chip | `Profile` | avatar + username; `size` sm / md / lg, `showName` |
| Whole-view loading | `LoadingFallback` | centred spinner (+ optional text) while a lazy view loads |
| Collapsible sections | `Accordion` (`AccordionItem`, `AccordionTrigger`, `AccordionContent`) | FAQ-like or advanced settings |

## Patterns

- **Page**: `PageHeader` → (optional `Tabs`) → content. Primary action sits in `PageHeader` `actions` (a `brand` button) or as the `EmptyState` action when the list is empty.
- **List of people / items**: `ListItem` rows inside a `Card`, or a grid of row cards (`grid-cols-1 md:grid-cols-2 gap-4`); filter input above the list; row actions trailing (`outline` / `ghost` small buttons, icon + label).
- **Sheet vs. dialog**: `Sheet` with a `SidePanel` (slides in from the right, 75% wide on phones, max 384px from `sm`) for browsing or managing a collection; `Dialog` for a short task that is completed or cancelled; `ConfirmationPopup` for anything destructive.
- **Forms**: one column on phones, label above field, helper text below, buttons bottom-right side by side (`DialogFooter`), main action `brand`, cancel `outline`.
- **Counts**: a `Badge shape=count variant=solid-danger` on the trigger for things waiting for the user (e.g. pending invitations on the Invitations button); `brand` only for notifications.

## Iconography

- **lucide** icons only (outline, default 2px stroke). Sizes: `size-4` inline and in buttons, `size-5` navigation, `size-6` in `PageHeader` / `EmptyState` tiles.
- Icons are `currentColor`: `muted-foreground` when decorative, `brand-text` in brand tiles, status `-text` colours for status.
- No emoji as icons, no illustrations, no stock photos. User avatars and group images are the only photos.

## Logo

- `assets/Logos/flaner-icon.svg` — the app icon: an italic “F” (12° slant) drawn as a route, its arms ending in two stops (ring at the top arm, ring with a small gap after the crossbar), ink on a `brand` tile with `radius-3xl`-like corners. Ink and amber only — no gradient, no white. Never stretch, recolour or redraw it; PNGs come from the SVG (`npm run icons`).
- Inside the app the same icon (`/flaner-icon.svg`) leads the wordmark “FLANER” (font-black, wide tracking, `brand-text`): 40px + `text-2xl` in the sidebar header, 32px + `text-lg` in the mobile top bar, 56px above the heading on the sign-in card. Decorative there (`alt=""`): the wordmark names the link.

## Don't

- Don't use raw colours, hex values or Tailwind palette colours (`amber-500`, `white/5`, `zinc-900`); only the tokens above.
- Don't put white text on `brand`; don't use `brand` for text on light backgrounds (use `brand-text`).
- Don't add new fonts, gradients (other than the avatar fallback), glassmorphism, coloured left-border cards or decorative illustrations.
- Don't design desktop-only layouts or separate mobile screens; don't use font sizes under `text-3xs` outside calendar grids.
- Don't invent components when one above fits; if nothing fits, mark the new element as a proposal.
