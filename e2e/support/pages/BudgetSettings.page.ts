import { type Locator, type Page } from "@playwright/test";

/** `/planning/budget/settings` once the budget is unlocked: Accounts & security, Categories and Rules tabs. */
export class BudgetSettingsPage {
  readonly page: Page;
  readonly lockButton: Locator;
  readonly accountRows: Locator;

  constructor(page: Page) {
    this.page = page;
    const main = page.getByRole("main");
    this.lockButton = main.getByRole("button", { name: /^(lock( budget)?|zablokuj( budżet)?)$/i });
    this.accountRows = main.getByRole("region", { name: /^(accounts|konta)$/i }).getByRole("listitem");
  }

  async addAccount(name: string) {
    await this.page.getByRole("main").getByRole("button", { name: /^(add account|dodaj konto)$/i }).click();
    const dialog = this.page.getByRole("dialog", { name: /^(add account|dodaj konto)$/i });
    await dialog.getByLabel(/^(account name|nazwa konta)$/i).fill(name);
    await dialog.getByRole("button", { name: /^(add account|dodaj konto)$/i }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /** Opens the ⋯ menu of an account and picks an item. */
  async accountAction(name: string, item: RegExp) {
    await (await this.accountMenuItem(name, item)).click();
  }

  /** Opens the ⋯ menu of an account; resolves with one of its items (e.g. to check it is disabled). */
  async accountMenuItem(name: string, item: RegExp): Promise<Locator> {
    await this.page.getByRole("button", { name: new RegExp(`^(actions for|akcje dla) ${name}$`, "i") }).click();
    return this.page.getByRole("menuitem", { name: item });
  }

  /** An account row of the Accounts list, by name. */
  accountRow(name: string): Locator {
    return this.accountRows.filter({ hasText: name });
  }

  /** The Shared badge of an account row. */
  sharedBadge(name: string): Locator {
    return this.accountRow(name).getByText(/^(shared|wspólne)$/i);
  }

  /** Deletes an account (the owner) from its ⋯ menu, after confirmation. */
  async deleteAccount(name: string) {
    await this.accountAction(name, /^(delete|usuń)$/i);
    const dialog = this.page.getByRole("dialog", { name: new RegExp(`^(delete|usunąć) ${name}\\?$`, "i") });
    await dialog.getByRole("button", { name: /^(delete account|usuń konto)$/i }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /** The shared accounts an open Reset budget dialog lists (unlocked only: locked it counts them). */
  resetSharedAccounts(dialog: Locator): Locator {
    return dialog.getByRole("listitem");
  }

  /** Opens Reset budget from the Security section; resolves with its dialog. */
  async openReset(): Promise<Locator> {
    await this.page.getByRole("main").getByRole("button", { name: /^(reset budget|zresetuj budżet)$/i }).click();
    return this.page.getByRole("dialog", { name: /^(reset the budget\?|zresetować budżet\?)$/i });
  }

  /** Opens the Members sheet of an account from its row. */
  async openMembers(account: string): Promise<Locator> {
    await this.page.getByRole("button", { name: new RegExp(`^(members of|członkowie konta) ${account}$`, "i") }).click();
    return this.page.getByRole("dialog", { name: account, exact: true });
  }

  /**
   * Invites a friend to an account (the only one listed, unless `friend` names them); resolves with the still open
   * Members sheet. With a Key change warning the invitation waits for it (`keyChangeWarning`).
   */
  async inviteFriend(account: string, friend?: string): Promise<Locator> {
    const members = await this.openMembers(account);
    await this.sendInvitation(members, account, friend);
    return members;
  }

  /** Invites a friend from an already open Members sheet (see `inviteFriend`). */
  async sendInvitation(members: Locator, account: string, friend?: string) {
    await members.getByRole("button", { name: /^(invite a friend|zaproś znajomego)$/i }).click();
    await this.sendFromInviteDialog(account, friend);
  }

  /** Clicks Send invitation in the open invite dialog (the only friend listed, unless `friend` names them). */
  async sendFromInviteDialog(account: string, friend?: string) {
    const dialog = this.inviteDialog(account);
    const rows = friend ? dialog.getByRole("listitem").filter({ hasText: friend }) : dialog;
    await rows.getByRole("button", { name: /^(send invitation|wyślij zaproszenie)$/i }).click();
  }

  /** The invite dialog of an account (closed once the invitation is sent). */
  inviteDialog(account: string): Locator {
    return this.page.getByRole("dialog", {
      name: new RegExp(`^(invite a friend to|zaproś znajomego do konta) ${account}$`, "i"),
    });
  }

  /** The Key change warning about `friend`, shown instead of sending the invitation. */
  keyChangeWarning(friend: string): Locator {
    return this.page.getByRole("dialog", { name: new RegExp(`^(${friend}’s key has changed|zmiana klucza: ${friend})$`, "i") });
  }

  /** Cancel on the Key change warning: nothing is sent, the invite dialog stays open. */
  async cancelKeyChange(friend: string) {
    const warning = this.keyChangeWarning(friend);
    await warning.getByRole("button", { name: /^(cancel|anuluj)$/i }).click();
    await warning.waitFor({ state: "hidden" });
  }

  /** "Trust the new key and invite" on the Key change warning. */
  async trustNewKey(friend: string) {
    const warning = this.keyChangeWarning(friend);
    await warning.getByRole("button", { name: /^(trust the new key and invite|zaufaj nowemu kluczowi i zaproś)$/i }).click();
    await warning.waitFor({ state: "hidden" });
  }

  /** The Safety code a dialog shows (its digits, without the group spacing). */
  safetyCode(dialog: Locator): Locator {
    return dialog.getByLabel(/^(safety code|kod bezpieczeństwa)$/i);
  }

  /** Closes the open sheet, dialog or menu. */
  async closeOverlay() {
    await this.page.keyboard.press("Escape");
  }

  /** The owner cancels a pending invitation from the open Members sheet. */
  async cancelInvitation(members: Locator, invitee: string) {
    await members
      .getByRole("button", { name: new RegExp(`^(cancel invitation|anuluj zaproszenie): ${invitee}$`, "i") })
      .click();
  }

  /** The owner opens a Co-owner's More menu (Make Account owner, Remove) in the open Members sheet. */
  async openMemberMenu(members: Locator, member: string) {
    await members.getByRole("button", { name: new RegExp(`^(more actions for|więcej akcji:) ${member}$`, "i") }).click();
  }

  /** The owner removes a Co-owner from the open Members sheet, after confirmation. */
  async removeMember(members: Locator, member: string) {
    await this.openMemberMenu(members, member);
    await this.page.getByRole("menuitem", { name: new RegExp(`^(remove|usuń) ${member} (from the account|z konta)$`, "i") }).click();
    const dialog = this.page.getByRole("dialog", { name: new RegExp(`^(remove|usunąć) ${member} (from|z) `, "i") });
    await dialog.getByRole("button", { name: /^(remove|usuń)$/i }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /** The owner hands the account over to a Co-owner from the open Members sheet, after confirmation. */
  async makeOwner(members: Locator, member: string) {
    await this.openMemberMenu(members, member);
    await this.page
      .getByRole("menuitem", {
        name: new RegExp(`^(make ${member} the account owner|przekaż własność konta użytkownikowi ${member})$`, "i"),
      })
      .click();
    const dialog = this.page.getByRole("dialog", {
      name: new RegExp(`^(make ${member} the owner of .+|przekazać własność .+ użytkownikowi ${member})\\?$`, "i"),
    });
    await dialog.getByRole("button", { name: /^(make owner|przekaż własność)$/i }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /** A member row of the open Members sheet, by username. */
  member(members: Locator, username: string): Locator {
    return members.getByRole("listitem").filter({ hasText: username });
  }

  /** The Check button of the pending Account invitation list on a Budget page. */
  get reviewInvitationButton(): Locator {
    return this.page.getByRole("main").getByRole("button", { name: /^(check|sprawdź)$/i });
  }

  /** Accepts the only pending Account invitation from the banner of a Budget page. */
  async acceptInvitation() {
    await this.answerInvitation(/^(accept|akceptuj)$/i);
  }

  /** Rejects the only pending Account invitation from the banner of a Budget page. */
  async rejectInvitation() {
    await this.answerInvitation(/^(reject|odrzuć)$/i);
  }

  private async answerInvitation(answer: RegExp) {
    await this.reviewInvitationButton.click();
    const dialog = this.page.getByRole("dialog", { name: /^(invitation to a shared account|zaproszenie do wspólnego konta)$/i });
    await dialog.getByRole("button", { name: answer }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /** A Co-owner leaves a shared account from its Members sheet, after confirmation. */
  async leaveAccount(account: string) {
    const members = await this.openMembers(account);
    await members.getByRole("button", { name: /^(leave account|opuść konto)$/i }).click();
    const dialog = this.page.getByRole("dialog", { name: new RegExp(`^(leave|opuścić) ${account}\\?$`, "i") });
    await dialog.getByRole("button", { name: /^(leave account|opuść konto)$/i }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /** Opens the view from the sidebar (in-app navigation keeps the budget unlocked). */
  async openFromNav() {
    await this.page.getByRole("link", { name: /^(settings|ustawienia)$/i }).click();
  }

  /** Opens a tab by its name (Categories → `#categories`, Rules → `#rules`). */
  async openTab(name: RegExp) {
    await this.page.getByRole("tab", { name }).click();
  }

  /** A row of the Rules tab, by one of its keywords (each an editable field). */
  ruleRow(keyword: string): Locator {
    return this.page
      .getByRole("main")
      .getByRole("listitem")
      .filter({ has: this.page.locator(`input[value="${keyword}"]`) });
  }

  /** Replaces a payee keyword of a rule (found by a keyword) in its edit dialog and saves. */
  async editRulePayeeKeyword(rule: string, from: string, to: string) {
    await this.ruleRow(rule).getByRole("button", { name: /^(edit the rule for|edytuj regułę dla) /i }).click();
    const dialog = this.page.getByRole("dialog", { name: /^(edit rule|edytuj regułę)$/i });
    await dialog.getByRole("button", { name: from, exact: true }).click();
    await dialog.getByRole("textbox", { name: /^(keyword|słowo kluczowe)$/i }).fill(to);
    await this.page.keyboard.press("Enter");
    await dialog.getByRole("button", { name: /^(save|zapisz)$/i }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  get tabPanel(): Locator {
    return this.page.getByRole("tabpanel");
  }

  /** The Expense categories card of the Categories tab. */
  get expenseCategories(): Locator {
    return this.page.getByRole("region", { name: /^(expense categories|kategorie wydatków)$/i });
  }

  /** The expense main categories by name, in the order shown (from their drag handles, while collapsed). */
  async expenseCategoryOrder(): Promise<string[]> {
    const handles = this.expenseCategories.getByRole("button", { name: /^(move|przenieś) /i });
    const labels = await handles.evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label") ?? ""));
    return labels.map((label) => label.replace(/^\S+ /, ""));
  }

  /** Adds an expense category with the icon and colour picked by their tiles' titles. */
  async addExpenseCategory({ name, icon, color }: { name: string; icon: RegExp; color: number }) {
    await this.expenseCategories.getByRole("button", { name: /^(add category|dodaj kategorię)$/i }).click();
    const dialog = this.page.getByRole("dialog", { name: /^(add category|dodaj kategorię)$/i });
    await dialog.getByLabel(/^(name|nazwa)$/i).fill(name);
    // The radios are drawn by their tiles: pick by clicking the tile
    await dialog.getByTitle(icon).click();
    await dialog.getByTitle(new RegExp(`^(colour|kolor) ${color}$`, "i")).click();
    await dialog.getByRole("button", { name: /^(add|dodaj)$/i }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /**
   * Moves an expense category one place up by keyboard (Space, ArrowUp, Space) on its drag handle. Each key waits
   * for its screen-reader announcement, since the next key needs the measured positions.
   */
  async moveExpenseCategoryUpByKeyboard(name: string, { from, total }: { from: number; total: number }) {
    const announced = (position: number) =>
      this.page
        .getByText(new RegExp(`^${name} (is at position|jest na pozycji) ${position} (of|z) ${total}\\.$`, "i"))
        .waitFor({ state: "attached" });
    await this.expenseCategories.getByRole("button", { name: new RegExp(`^(move|przenieś) ${name}$`, "i") }).focus();
    await this.page.keyboard.press("Space");
    await announced(from);
    await this.page.keyboard.press("ArrowUp");
    await announced(from - 1);
    await this.page.keyboard.press("Space");
  }

  async expandExpenseCategory(name: RegExp) {
    await this.expenseCategories
      .getByRole("button", { name: new RegExp(`^(show subcategories of|pokaż podkategorie) (${name.source})$`, "i") })
      .click();
  }

  /** Opens the delete dialog of an expense category or subcategory from its ⋯ menu. */
  async openDeleteCategory(name: RegExp): Promise<Locator> {
    await this.expenseCategories
      .getByRole("button", { name: new RegExp(`^(actions for|akcje dla) (${name.source})$`, "i") })
      .click();
    await this.page.getByRole("menuitem", { name: /^(delete|usuń)$/i }).click();
    return this.page.getByRole("dialog");
  }

  /** Picks the replacement in the open delete dialog and confirms. */
  async confirmDeleteCategory(dialog: Locator, replacement: string) {
    await dialog.getByLabel(/^(move their transactions to|przenieś ich transakcje do)$/i).fill(replacement);
    await this.page.keyboard.press("Enter");
    await dialog.getByText(replacement, { exact: true }).last().waitFor();
    await dialog.getByRole("button", { name: /^(yes, delete|tak, usuń)$/i }).click();
    await dialog.waitFor({ state: "hidden" });
  }

  /** The open terms of a received invitation. */
  get invitationTerms(): Locator {
    return this.page.getByRole("dialog", { name: "Invitation to a shared account" });
  }

  async closeInvitationTerms() {
    await this.page.keyboard.press("Escape");
    await this.invitationTerms.waitFor({ state: "hidden" });
  }
}
