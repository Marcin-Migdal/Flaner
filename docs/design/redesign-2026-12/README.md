# Redesign, December 2026: chosen designs

Reference images of every design the owner chose in the [redesign pilot canvas](https://claude.ai/artifact/WEMHdpBb4Rqc7fiZ7uhMbf) (private to the owner). They are here so that cloud sessions implementing the per-view issues can see them. Light theme; `…Dark` files show the dark theme. Image titles are the board names on the canvas (Polish).

The Start page is not part of this round (it waits for the dashboard, #363), and these stay as they are today: Friends, the groups list, the section tile pages (removed, their addresses redirect to Start).

## Shared rules (implemented first, in #364)

- Every dialog and sheet has the page background (beige); every form field is white; nothing inside a dialog blends into the beige (grey boxes become white with a border).
- On a phone every dialog is a bottom sheet as tall as its content.
- One look: brand main buttons (never black), framed Cancel, a line under every dialog title, dialog titles name the action ("Dodaj …" / "Utwórz …"), every page title has its icon, selected chips use the brand tint, strong tabs everywhere.
- Counters of things waiting for the user are red; the notifications counter stays brand.
- One search component (`IconTextField` / `SearchBar`) everywhere, no line after the icon.
- Lists with action buttons keep the buttons on shared columns.
- Every design covers extreme states: long and empty lists, every conditional button at once, each role, clipped texts with a max width and a tooltip.

## Group details

Header card as today, join requests panel next to the people (hidden without the permission), people grouped, search in the same row as the title.

Canvas page: [Group details](https://claude.ai/artifact/WEMHdpBb4Rqc7fiZ7uhMbf#page-grupa)

- B · Nowy układ · telefon · jasny: [grupaBPhone.webp](group-details/grupaBPhone.webp)
- B · Nowy układ · telefon · ciemny: [grupaBPhoneDark.webp](group-details/grupaBPhoneDark.webp)
- B · Nowy układ · desktop · jasny: [grupaBDesktop.webp](group-details/grupaBDesktop.webp)
- B · Nowy układ · desktop · ciemny: [grupaBDesktopDark.webp](group-details/grupaBDesktopDark.webp)
- B · Wszystko naraz · telefon: [grupaBMaxPhone.webp](group-details/grupaBMaxPhone.webp)
- B · Brak próśb · telefon: [grupaBEmptyPhone.webp](group-details/grupaBEmptyPhone.webp)
- B · Bez uprawnień · telefon: [grupaBMemberPhone.webp](group-details/grupaBMemberPhone.webp)
- B · Wszystko naraz · desktop: [grupaBMaxDesktop.webp](group-details/grupaBMaxDesktop.webp)
- B · Brak próśb · desktop: [grupaBEmptyDesktop.webp](group-details/grupaBEmptyDesktop.webp)
- B · Bez uprawnień · desktop: [grupaBMemberDesktop.webp](group-details/grupaBMemberDesktop.webp)

## Spooler: spools

Version B (shelf) with spent spools, templates list and empty state; template form keeps today's layout in a bottom sheet on the phone.

Canvas page: [Spooler: spools](https://claude.ai/artifact/WEMHdpBb4Rqc7fiZ7uhMbf#page-spooler)

- B · Nowy układ · telefon · jasny: [spoolerBPhone.webp](spooler/spoolerBPhone.webp)
- B · Nowy układ · telefon · ciemny: [spoolerBPhoneDark.webp](spooler/spoolerBPhoneDark.webp)
- B · Nowy układ · desktop · jasny: [spoolerBDesktop.webp](spooler/spoolerBDesktop.webp)
- B · Nowy układ · desktop · ciemny: [spoolerBDesktopDark.webp](spooler/spoolerBDesktopDark.webp)

## Navigation

Desktop: flat list with foldable sections (folded state saved in `users/{uid}`), footer with notifications and the account always visible. Phone: the menu slides in, no bottom navigation bar.

Canvas page: [Navigation](https://claude.ai/artifact/WEMHdpBb4Rqc7fiZ7uhMbf#page-nawigacja)

- Wszystko rozwinięte · jasny: [navDesktop.webp](navigation/navDesktop.webp)
- Wszystko rozwinięte · ciemny: [navDesktopDark.webp](navigation/navDesktopDark.webp)
- Działy zwinięte, bieżąca strona w środku: [navDesktopFolded.webp](navigation/navDesktopFolded.webp)
- Najwięcej pozycji: w Budżecie: [navDesktopBudget.webp](navigation/navDesktopBudget.webp)
- Panel zwinięty do ikon: [navDesktopRail.webp](navigation/navDesktopRail.webp)
- Niskie okno: przewija się lista, stopka zostaje: [navDesktopScroll.webp](navigation/navDesktopScroll.webp)
- Nowe menu · jasny: [navPhone.webp](navigation/navPhone.webp)
- Nowe menu · ciemny: [navPhoneDark.webp](navigation/navPhoneDark.webp)
- Działy zwinięte: [navPhoneFolded.webp](navigation/navPhoneFolded.webp)
- Najwięcej pozycji: w Budżecie: [navPhoneBudget.webp](navigation/navPhoneBudget.webp)
- Mały telefon: przewija się lista, stopka zostaje: [navPhoneScroll.webp](navigation/navPhoneScroll.webp)

## Invitations (one component)

One invitation component for the whole app: a strip with the count and "Accept all" (from two items), rows with ✕ then ✓; sent ones have only ✕; Budget uses "Check" instead of ✓.

Canvas page: [Invitations (one component)](https://claude.ai/artifact/WEMHdpBb4Rqc7fiZ7uhMbf#page-prosby)

- Znajomi: otrzymane i wysłane: [invFriends.webp](invitations/invFriends.webp)
- Znajomi: otrzymane i wysłane · ciemny: [invFriendsDark.webp](invitations/invFriendsDark.webp)
- Grupy: [invGroups.webp](invitations/invGroups.webp)
- Grupy · ciemny: [invGroupsDark.webp](invitations/invGroupsDark.webp)
- Budżet: najpierw warunki: [invBudget.webp](invitations/invBudget.webp)
- Budżet: najpierw warunki · ciemny: [invBudgetDark.webp](invitations/invBudgetDark.webp)
- W trakcie, długi nick: [invBusy.webp](invitations/invBusy.webp)
- W trakcie, długi nick · ciemny: [invBusyDark.webp](invitations/invBusyDark.webp)
- Jedna prośba i brak: [invFew.webp](invitations/invFew.webp)
- Jedna prośba i brak · ciemny: [invFewDark.webp](invitations/invFewDark.webp)
- „Akceptuj wszystkie”: potwierdzenie: [invAll.webp](invitations/invAll.webp)
- „Akceptuj wszystkie”: potwierdzenie · ciemny: [invAllDark.webp](invitations/invAllDark.webp)

## Sign-in and notifications

Sign-in follows the device theme and language with a switch at the top; on the phone the content sits near the middle. Notifications: a full bottom sheet on the phone, invitations answered in place.

Canvas page: [Sign-in and notifications](https://claude.ai/artifact/WEMHdpBb4Rqc7fiZ7uhMbf#page-logowanie)

- Logowanie: [loginPhone.webp](sign-in/loginPhone.webp)
- Logowanie · ciemny: [loginPhoneDark.webp](sign-in/loginPhoneDark.webp)
- Rejestracja: [signupPhone.webp](sign-in/signupPhone.webp)
- Rejestracja z błędami: [signupErrPhone.webp](sign-in/signupErrPhone.webp)
- Potwierdzenie e-maila: [verifyPhone.webp](sign-in/verifyPhone.webp)
- Logowanie: [loginDesktop.webp](sign-in/loginDesktop.webp)
- Logowanie · ciemny: [loginDesktopDark.webp](sign-in/loginDesktopDark.webp)
- Nowe powiadomienia: [notifPhone.webp](sign-in/notifPhone.webp)
- Nowe powiadomienia · ciemny: [notifPhoneDark.webp](sign-in/notifPhoneDark.webp)
- Brak nowych: [notifEmptyPhone.webp](sign-in/notifEmptyPhone.webp)
- Desktop: okno przy menu: [notifDesktop.webp](sign-in/notifDesktop.webp)

## Group management and new group

Manage group: tabs Group / People / Permissions in a side sheet on desktop; the desktop photo picker stays as today (two boxes), one row on the phone. "Utwórz grupę" with a visibility choice. "Zaproś do grupy" keeps today's dialog.

Canvas page: [Group management and new group](https://claude.ai/artifact/WEMHdpBb4Rqc7fiZ7uhMbf#page-grupy)

- Grupa: [manageInfoD.webp](group-manage/manageInfoD.webp)
- Grupa · ciemny: [manageInfoDDark.webp](group-manage/manageInfoDDark.webp)
- Osoby: [managePeopleD.webp](group-manage/managePeopleD.webp)
- Uprawnienia: [managePermD.webp](group-manage/managePermD.webp)
- Administrator bez edycji grupy, dużo osób: [manageOnlyD.webp](group-manage/manageOnlyD.webp)
- Grupa: [manageInfo.webp](group-manage/manageInfo.webp)
- Grupa · ciemny: [manageInfoDark.webp](group-manage/manageInfoDark.webp)
- Osoby: [managePeople.webp](group-manage/managePeople.webp)
- Uprawnienia: [managePerm.webp](group-manage/managePerm.webp)
- Bez edycji grupy, dużo osób: [manageOnly.webp](group-manage/manageOnly.webp)
- Osoby: brak wyników: [manageNone.webp](group-manage/manageNone.webp)
- Telefon: [groupCreate.webp](group-manage/groupCreate.webp)
- Telefon · ciemny: [groupCreateDark.webp](group-manage/groupCreateDark.webp)
- Desktop: [groupCreateD.webp](group-manage/groupCreateD.webp)
- Desktop: [bd-ginvite-light-desktop.webp](group-manage/bd-ginvite-light-desktop.webp)
- Telefon: [bd-ginvite-light-mobile.webp](group-manage/bd-ginvite-light-mobile.webp)

## Calendar (Terminarz)

Event controls on top, calendar full width; "People and votes" panel with an "Add people" step; availability grid with column lines and the summary pinned to the bottom. "Utwórz wydarzenie" keeps today's dialog with small fixes.

Canvas page: [Calendar (Terminarz)](https://claude.ai/artifact/WEMHdpBb4Rqc7fiZ7uhMbf#page-terminarz)

- Miesiąc: [calMonth.webp](calendar/calMonth.webp)
- Miesiąc · ciemny: [calMonthDark.webp](calendar/calMonthDark.webp)
- Termin potwierdzony: [calFinal.webp](calendar/calFinal.webp)
- Dostępność: [calGrid.webp](calendar/calGrid.webp)
- Dostępność · ciemny: [calGridDark.webp](calendar/calGridDark.webp)
- Dużo osób i terminów: [calGridMax.webp](calendar/calGridMax.webp)
- 1 · Klik w ikony osób: lista i „Dodaj osoby”: [calPeople.webp](calendar/calPeople.webp)
- 1 · Klik w ikony osób: lista i „Dodaj osoby” · ciemny: [calPeopleDark.webp](calendar/calPeopleDark.webp)
- 2 · Klik w „Dodaj osoby”: [calAdd.webp](calendar/calAdd.webp)
- 2 · Klik w „Dodaj osoby” · ciemny: [calAddDark.webp](calendar/calAddDark.webp)
- 2a · Po wpisaniu nazwy: [calPeopleFind.webp](calendar/calPeopleFind.webp)
- Uczestnik: bez dodawania: [calPeopleGuest.webp](calendar/calPeopleGuest.webp)
- Miesiąc: [calPhMonth.webp](calendar/calPhMonth.webp)
- Miesiąc · ciemny: [calPhMonthDark.webp](calendar/calPhMonthDark.webp)
- Dostępność: [calPhGrid.webp](calendar/calPhGrid.webp)
- Dostępność · ciemny: [calPhGridDark.webp](calendar/calPhGridDark.webp)
- Osoby i głosy: 1 · lista: [calPhPeople.webp](calendar/calPhPeople.webp)
- Osoby i głosy: 2 · dodawanie: [calPhAdd.webp](calendar/calPhAdd.webp)
- Termin potwierdzony: [calPhFinal.webp](calendar/calPhFinal.webp)
- Dużo osób i terminów: [calPhMax.webp](calendar/calPhMax.webp)
- Po poprawkach · desktop: [bd-event-light-desktop.webp](calendar/bd-event-light-desktop.webp)
- Po poprawkach · telefon: [bd-event-light-mobile.webp](calendar/bd-event-light-mobile.webp)

## Splits (Rozliczenia)

Desktop keeps today's two panels with version A content: one balance card, tabs Expenses / Payments / Balances, "Simplify debts" next to the tabs, payment rows on shared columns. Phone: the same panels, one screen each. Expense form: today's layout with payer and date in one row; payment form: pick a debt or "Other payment".

Canvas page: [Splits (Rozliczenia)](https://claude.ai/artifact/WEMHdpBb4Rqc7fiZ7uhMbf#page-rozliczenia)

- Wydatki: [splitsHome.webp](splits/splitsHome.webp)
- Wydatki · ciemny: [splitsHomeDark.webp](splits/splitsHomeDark.webp)
- Spłaty: [splitsPaid.webp](splits/splitsPaid.webp)
- Salda: [splitsBal.webp](splits/splitsBal.webp)
- Wszystko naraz: [splitsMax.webp](splits/splitsMax.webp)
- Wszystko naraz · ciemny: [splitsMaxDark.webp](splits/splitsMaxDark.webp)
- Bez rozliczeń: [splitsNone.webp](splits/splitsNone.webp)
- Lista: [splitsPhList.webp](splits/splitsPhList.webp)
- Lista · ciemny: [splitsPhListDark.webp](splits/splitsPhListDark.webp)
- Wydatki: [splitsPhExp.webp](splits/splitsPhExp.webp)
- Wydatki · ciemny: [splitsPhExpDark.webp](splits/splitsPhExpDark.webp)
- Spłaty: [splitsPhPaid.webp](splits/splitsPhPaid.webp)
- Salda: [splitsPhBal.webp](splits/splitsPhBal.webp)
- Wszystko naraz: [splitsPhMax.webp](splits/splitsPhMax.webp)
- Wszystko naraz · ciemny: [splitsPhMaxDark.webp](splits/splitsPhMaxDark.webp)
- Bez rozliczeń: [splitsPhNone.webp](splits/splitsPhNone.webp)
- Telefon: [expForm.webp](splits/expForm.webp)
- Telefon · ciemny: [expFormDark.webp](splits/expFormDark.webp)
- Dokładne kwoty, długie nazwy: [expFormMax.webp](splits/expFormMax.webp)
- Desktop: [expFormDesktop.webp](splits/expFormDesktop.webp)
- Spłata długu: [settleForm.webp](splits/settleForm.webp)
- Spłata długu · ciemny: [settleFormDark.webp](splits/settleFormDark.webp)
- Inna spłata: [settleOther.webp](splits/settleOther.webp)
- Dużo długów, dług się zmienił: [settleMax.webp](splits/settleMax.webp)
- Desktop: [settleFormDesktop.webp](splits/settleFormDesktop.webp)

## Spooler: lists, forms, history

Canvas page: [Spooler: lists, forms, history](https://claude.ai/artifact/WEMHdpBb4Rqc7fiZ7uhMbf#page-spooler2)

- Ze zużytymi: [spFullPhone.webp](spooler/spFullPhone.webp)
- Ze zużytymi · ciemny: [spFullPhoneDark.webp](spooler/spFullPhoneDark.webp)
- Szablony: [spTemplatesPhone.webp](spooler/spTemplatesPhone.webp)
- Bez szablonów: [spEmptyPhone.webp](spooler/spEmptyPhone.webp)
- Ze zużytymi: [spFullDesktop.webp](spooler/spFullDesktop.webp)
- Ze zużytymi · ciemny: [spFullDesktopDark.webp](spooler/spFullDesktopDark.webp)
- Szablony: [spTemplatesDesktop.webp](spooler/spTemplatesDesktop.webp)
- Szablon: [tplForm.webp](spooler/tplForm.webp)
- Szablon · ciemny: [tplFormDark.webp](spooler/tplFormDark.webp)
- Szablon: własny kolor, długie nazwy, błąd: [tplFormFull.webp](spooler/tplFormFull.webp)
- Szpula: [spForm.webp](spooler/spForm.webp)
- Wydruk: [printForm.webp](spooler/printForm.webp)
- Historia: [spHist.webp](spooler/spHist.webp)

## Settings

Desktop keeps section titles on the left; big segmented toggles; photo: add / change with crop and delete next to it, drop hint on desktop, crop step as a dialog or a bottom sheet.

Canvas page: [Settings](https://claude.ai/artifact/WEMHdpBb4Rqc7fiZ7uhMbf#page-ustawienia)

- Bez zdjęcia: [settingsD.webp](settings/settingsD.webp)
- Bez zdjęcia · ciemny: [settingsDDark.webp](settings/settingsDDark.webp)
- Ze zdjęciem, długa nazwa: [settingsPicD.webp](settings/settingsPicD.webp)
- Po zmianie nazwy i zdjęcia: [settingsDirtyD.webp](settings/settingsDirtyD.webp)
- 1 · Przeciąganie pliku: [settingsDrop.webp](settings/settingsDrop.webp)
- 2 · Kadrowanie: [settingsCrop.webp](settings/settingsCrop.webp)
- 2 · Kadrowanie · ciemny: [settingsCropDark.webp](settings/settingsCropDark.webp)
- Zły plik: [settingsErr.webp](settings/settingsErr.webp)
- Bez zdjęcia: [settingsP.webp](settings/settingsP.webp)
- Bez zdjęcia · ciemny: [settingsPDark.webp](settings/settingsPDark.webp)
- Ze zdjęciem, długa nazwa: [settingsPicP.webp](settings/settingsPicP.webp)
- Kadrowanie: [settingsCropP.webp](settings/settingsCropP.webp)
- Po zmianie nazwy i zdjęcia: [settingsDirtyP.webp](settings/settingsDirtyP.webp)

## Budget after the shared rules

The Budget is already built; these are the real screens with the shared rules applied (see below). Its original designs are separate canvases.

Canvas page: [Budget after the shared rules](https://claude.ai/artifact/WEMHdpBb4Rqc7fiZ7uhMbf#page-budzet)

- Podsumowanie · desktop: [bd-v-summary-light-desktop.webp](budget/bd-v-summary-light-desktop.webp)
- Transakcje · desktop: [bd-v-transactions-light-desktop.webp](budget/bd-v-transactions-light-desktop.webp)
- Ustawienia · desktop: [bd-v-settings-light-desktop.webp](budget/bd-v-settings-light-desktop.webp)
- Podsumowanie · telefon: [bd-v-summary-light-mobile.webp](budget/bd-v-summary-light-mobile.webp)
- Transakcje · telefon: [bd-v-transactions-light-mobile.webp](budget/bd-v-transactions-light-mobile.webp)
- Ustawienia · telefon: [bd-v-settings-light-mobile.webp](budget/bd-v-settings-light-mobile.webp)
- Odblokowanie · telefon: [bd-gate-light-mobile.webp](budget/bd-gate-light-mobile.webp)
- Dodaj transakcję: [bd-add-light-mobile.webp](budget/bd-add-light-mobile.webp)
- Filtry: [bd-filters-light-mobile.webp](budget/bd-filters-light-mobile.webp)
- Dodaj limit: [bd-limit-light-mobile.webp](budget/bd-limit-light-mobile.webp)
- Dodaj konto: [bd-account-light-mobile.webp](budget/bd-account-light-mobile.webp)
- Dodaj kategorię: [bd-category-light-mobile.webp](budget/bd-category-light-mobile.webp)
- Członkowie konta: [bd-members-light-mobile.webp](budget/bd-members-light-mobile.webp)
- Zaproś znajomego: [bd-invite-light-mobile.webp](budget/bd-invite-light-mobile.webp)
- Zaproszenie do konta: [bd-invitation-light-mobile.webp](budget/bd-invitation-light-mobile.webp)
- Zmień hasło: [bd-passphrase-light-mobile.webp](budget/bd-passphrase-light-mobile.webp)
- Nowy klucz odzyskiwania: [bd-recovery-light-mobile.webp](budget/bd-recovery-light-mobile.webp)
- Usuń konto: [bd-delete-light-mobile.webp](budget/bd-delete-light-mobile.webp)
- Zresetuj budżet: [bd-reset-light-mobile.webp](budget/bd-reset-light-mobile.webp)
- Dodaj transakcję: [bd-add-light-desktop.webp](budget/bd-add-light-desktop.webp)
- Dodaj limit: [bd-limit-light-desktop.webp](budget/bd-limit-light-desktop.webp)
- Dodaj konto: [bd-account-light-desktop.webp](budget/bd-account-light-desktop.webp)
- Dodaj kategorię: [bd-category-light-desktop.webp](budget/bd-category-light-desktop.webp)
- Członkowie konta: [bd-members-light-desktop.webp](budget/bd-members-light-desktop.webp)
- Zmień hasło: [bd-passphrase-light-desktop.webp](budget/bd-passphrase-light-desktop.webp)
