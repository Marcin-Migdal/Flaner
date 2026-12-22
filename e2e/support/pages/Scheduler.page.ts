import { type Locator, type Page } from "@playwright/test";

/** The event scheduler (`/planning/scheduling`), showing the selected event. */
export class SchedulerPage {
  readonly page: Page;
  readonly root: Locator;
  readonly dialog: Locator;
  /** The header's count of people who have not voted on any date yet. */
  readonly notVoted: Locator;
  readonly dateConfirmed: Locator;
  /** The "⋮" menu of the selected event. */
  readonly moreActionsButton: Locator;

  constructor(page: Page) {
    this.page = page;
    // The event's name (or "No events found") is the page's only level-1 heading
    this.root = page.getByRole("heading", { level: 1 });
    this.dialog = page.getByRole("dialog");
    this.notVoted = page.getByText(/\d+ not voting/i);
    this.dateConfirmed = page.getByText(/date confirmed/i).first();
    this.moreActionsButton = page.getByRole("button", { name: /more actions/i });
  }

  async goto() {
    await this.page.goto("/planning/scheduling");
    await this.root.waitFor({ state: "visible" });
  }

  /** Votes "no" on every slot the signed-in participant has not voted on yet. */
  async markRemainingAsNo(count: number) {
    await this.moreActionsButton.click();
    await this.page.getByRole("menuitem", { name: new RegExp(`remaining dates as “no” \\(${count}\\)`, "i") }).click();
    await this.dialog.getByRole("button", { name: /^mark as no$/i }).click();
  }

  /** Participant: leaves the selected event. */
  async leave() {
    await this.moreActionsButton.click();
    await this.page.getByRole("menuitem", { name: /^leave event$/i }).click();
    await this.dialog.getByRole("button", { name: /^leave$/i }).click();
  }

  /** Creator only: finalizes the event on the slot the modal preselects (the top pick). */
  async finalizeTopSlot() {
    await this.page.getByRole("button", { name: /^confirm date$/i }).click();
    await this.page.getByRole("button", { name: /confirm this date/i }).click();
  }

  /** Opens the edit modal of the selected event (the organiser's "More actions" menu). */
  async openEdit() {
    await this.moreActionsButton.click();
    await this.page.getByRole("menuitem", { name: /^edit$/i }).click();
  }

  /** "People and votes": its organiser-only "Add people" button. */
  get addPeopleButton(): Locator {
    return this.dialog.getByRole("button", { name: /^add people$/i });
  }

  /** "People and votes": the organiser's remove buttons, one per other person. */
  get removePersonButtons(): Locator {
    return this.dialog.getByRole("button", { name: /remove .* from the event/i });
  }

  /** The header's participants button ("3 people"); `count` narrows it to that number. */
  peopleButton(count?: number): Locator {
    return this.page.getByRole("button", { name: new RegExp(`\\b${count ?? "\\d+"} (person|people)`, "i") });
  }

  /** A person (or a group) shown in the open panel, by name. */
  personInPanel(name: string): Locator {
    return this.dialog.getByText(name, { exact: true });
  }

  /** Organiser: opens the "Add people" step of the open panel. */
  async openAddPeople() {
    await this.addPeopleButton.click();
  }

  /** "Add people": adds a friend or a group (each add is saved at once). */
  async addToEvent(name: string) {
    await this.dialog.getByRole("button", { name: `Add ${name}` }).click();
  }

  /** "Add people": takes back what the add of this friend or group added. */
  async undoAdd(name: string) {
    await this.dialog.getByRole("button", { name: `Undo adding ${name}` }).click();
  }

  /** "Add people": back to the list with "Done". */
  async finishAdding() {
    await this.dialog.getByRole("button", { name: /^done$/i }).click();
  }

  /** Opens "People and votes" from the header's people button. */
  async openPeople() {
    await this.peopleButton().click();
    await this.dialog.getByRole("heading", { name: /people and votes/i }).waitFor();
  }

  /** The edit modal's notice that a finalized event takes only a new name and description. */
  get finalizedEditNotice(): Locator {
    return this.dialog.getByText(/only its name and description can be changed/i);
  }

  /** The edit modal's deadline field (hidden for a finalized event). */
  get deadlineField(): Locator {
    return this.dialog.getByText(/voting until/i);
  }

  /** Renames the event in the open edit modal and saves it. */
  async renameInEdit(name: string) {
    await this.dialog.getByLabel(/event name/i).fill(name);
    await this.dialog.getByRole("button", { name: /^save$/i }).click();
  }

  async reopenVoting() {
    await this.page.getByRole("button", { name: /reopen voting/i }).click();
    await this.dialog.getByRole("button", { name: /reopen voting/i }).click();
  }
}
