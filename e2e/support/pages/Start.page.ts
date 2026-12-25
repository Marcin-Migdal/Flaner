import { expect, type Locator, type Page } from "@playwright/test";

/** Start (`/`): the heading and the dashboard of widgets. */
export class StartPage {
  readonly page: Page;
  readonly heading: Locator;
  /** The full text of a clipped name, while it is hovered. */
  readonly tooltip: Locator;
  readonly editButton: Locator;
  /** In place of the heading while editing: Cancel, Undo, + Widget, Done. */
  readonly editBar: Locator;
  /** The window (a sheet on a phone) that lists the widgets missing from the dashboard. */
  readonly addWidgetWindow: Locator;
  /** Below the widgets while editing. */
  readonly restoreDefaultButton: Locator;
  /** In place of the widgets when there are none. */
  readonly emptyDashboard: Locator;
  /** Under the message of an empty dashboard; while editing the bar has one too. */
  readonly addFirstWidgetButton: Locator;
  readonly undoButton: Locator;
  /** Quick actions in the strip; one that does not fit is hidden there and listed under More. */
  readonly addExpenseAction: Locator;
  readonly addEventAction: Locator;
  readonly addTransactionAction: Locator;
  readonly recordPrintAction: Locator;
  readonly addSpoolAction: Locator;
  readonly moreActionsButton: Locator;
  /** The actions listed in the open More menu. */
  readonly moreActions: Locator;
  /** The strip in edit mode: its actions in order, and what stands there without any. */
  readonly editedActions: Locator;
  readonly noActionsNote: Locator;
  readonly addActionButton: Locator;
  readonly addActionWindow: Locator;
  readonly eventForm: Locator;
  readonly expenseForm: Locator;
  readonly settlementForm: Locator;
  readonly printForm: Locator;
  readonly spoolForm: Locator;
  /** The large Calendar's rows of events the user has voted on. */
  readonly calendarVotes: Locator;
  /** The short list opened by a day with several events, named after the day. */
  readonly calendarDayEvents: Locator;
  /** Start's own dialog when a quick action's form could not be loaded. */
  readonly formLoadError: Locator;
  readonly tryAgainButton: Locator;
  /** The dialog (a bottom sheet on a phone) opened by "Unlock" in a locked Budget widget. */
  readonly unlockDialog: Locator;
  /** Asks before leaving Start with unsaved changes. */
  readonly leaveDialog: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole("heading", { level: 1, name: "Start", exact: true });
    this.tooltip = page.getByRole("tooltip");
    this.editButton = page.getByRole("button", { name: "Edit", exact: true });
    this.editBar = page.getByRole("region", { name: "Editing the dashboard" });
    this.addWidgetWindow = page.getByRole("dialog", { name: "Add a widget" });
    this.restoreDefaultButton = page.getByRole("button", { name: "Restore default" });
    this.emptyDashboard = page.getByRole("heading", { name: "You have no widgets here" });
    this.addFirstWidgetButton = page.getByRole("button", { name: "Add a widget" });
    this.undoButton = this.editBar.getByRole("button", { name: "Undo" });
    const strip = page.getByRole("group", { name: "Quick actions" });
    this.addExpenseAction = strip.getByRole("button", { name: "Add an expense" });
    this.addEventAction = strip.getByRole("button", { name: "Add an event" });
    this.addTransactionAction = strip.getByRole("link", { name: "Add a transaction" });
    this.recordPrintAction = strip.getByRole("button", { name: "Record a print" });
    this.addSpoolAction = strip.getByRole("button", { name: "Add a spool" });
    this.moreActionsButton = strip.getByRole("button", { name: "More" });
    this.moreActions = page.getByRole("menu", { name: "More" }).getByRole("menuitem");
    this.editedActions = strip.getByRole("listitem");
    this.noActionsNote = strip.getByText("No quick actions. Outside editing the strip is hidden.");
    this.addActionButton = strip.getByRole("button", { name: "Add a quick action" });
    this.addActionWindow = page.getByRole("dialog", { name: "Add a quick action" });
    this.eventForm = page.getByRole("dialog", { name: "Create event" });
    this.expenseForm = page.getByRole("dialog", { name: "Add expense" });
    this.settlementForm = page.getByRole("dialog", { name: "Record a payment" });
    this.printForm = page.getByRole("dialog", { name: "Record Print" });
    this.spoolForm = page.getByRole("dialog", { name: "Add Spool" });
    this.calendarVotes = page.getByRole("region", { name: "Voting in progress" }).getByRole("listitem");
    this.calendarDayEvents = page.getByRole("dialog", { name: /^\d+ \w+$/ }).getByRole("link");
    const failedForm = page.getByRole("dialog", { name: "Add an event" });
    this.formLoadError = failedForm.getByText("The form could not be loaded");
    this.tryAgainButton = failedForm.getByRole("button", { name: "Try again" });
    this.unlockDialog = page.getByRole("dialog", { name: "Unlock your Budget" });
    this.leaveDialog = page.getByRole("dialog", { name: "Unsaved Changes" });
  }

  async goto() {
    await this.page.goto("/");
    await this.heading.waitFor();
  }

  /** Fills in the open event form with one slot in the middle of the next month and saves it (desktop layout). */
  async createEvent(name: string) {
    await this.eventForm.getByLabel("Name").fill(name);
    await this.eventForm.getByRole("button", { name: "Next", exact: true }).click();
    await this.eventForm.getByText("15", { exact: true }).click();
    await this.eventForm.getByText("16", { exact: true }).click();
    await this.eventForm.getByRole("button", { name: "Create event" }).click();
  }

  /** Fills in the open expense form and saves it in the split group it has chosen. */
  async createExpense(title: string, amount: string) {
    await this.expenseForm.getByLabel("Expense title").fill(title);
    await this.expenseForm.getByRole("spinbutton", { name: "Amount" }).fill(amount);
    await this.expenseForm.getByRole("button", { name: "Add expense" }).click();
  }

  /** The amount in the open payment form. */
  get settlementAmount(): Locator {
    return this.settlementForm.getByRole("spinbutton", { name: "Amount" });
  }

  /** Saves the open payment form as it is filled in. */
  async recordPayment() {
    await this.settlementForm.getByRole("button", { name: "Record a payment" }).click();
  }

  /** "Settle up" at the user's own debt in the Splits widget, shown once the widget is high enough. */
  settleUpButton(username: string): Locator {
    return this.widget("Splits").getByRole("button", { name: `Settle up: ${username}` });
  }

  /** Adds a spool from this template in the open spool form, with the name and weight the template suggests. */
  async createSpool(template: string) {
    await this.spoolForm.getByRole("combobox", { name: "Template" }).press("ArrowDown");
    await this.page.getByRole("option", { name: template }).click();
    await this.spoolForm.getByRole("button", { name: "Add Spool" }).click();
  }

  /** Chooses the spool in the open print form. */
  async pickSpool(name: string) {
    await this.printForm.getByRole("combobox", { name: "Spool" }).press("ArrowDown");
    await this.page.getByRole("option", { name }).click();
  }

  /** Fills in the open print form and saves it. */
  async recordPrint(modelWeight: string) {
    await this.printForm.getByLabel("Model weight from the slicer").fill(modelWeight);
    await this.printForm.getByRole("button", { name: "Record Print" }).click();
  }

  /** "Record Print" at a spool of a medium or large Spooler widget. */
  recordPrintButton(spool: string): Locator {
    return this.widget("Spooler").getByRole("button", { name: `Record Print: ${spool}` });
  }

  async closeMoreActions() {
    await this.page.keyboard.press("Escape");
    await this.moreActions.first().waitFor({ state: "hidden" });
  }

  /** A widget by its title. */
  widget(name: string): Locator {
    return this.page.getByRole("region", { name, exact: true });
  }

  /** The rows of a widget's list. */
  widgetRows(name: string): Locator {
    return this.widget(name).getByRole("listitem");
  }

  /** Follows the link of the row of a widget's list with this text. */
  async openWidgetRow(name: string, text: string) {
    await this.widgetRows(name).filter({ hasText: text }).getByRole("link").click();
  }

  /** A day marked in the Calendar's small month: a link to its event, or a button when there are several. */
  calendarDay(day: number): Locator {
    const grid = this.widget("Calendar").getByRole("grid");
    const name = new RegExp(`^${day} `);
    return grid.getByRole("link", { name }).or(grid.getByRole("button", { name }));
  }

  /** Opens the details of an item of Waiting for you by clicking its row. */
  async openWaiting(title: string) {
    await this.widgetRows("Waiting for you").getByRole("link", { name: title }).click();
  }

  /** The one button of an item of Waiting for you that is dealt with elsewhere. */
  async openWaitingAction(label: "Vote" | "Choose" | "Check") {
    await this.widget("Waiting for you").getByRole("button", { name: label }).click();
  }

  /** Accepts or declines an item of Waiting for you in its row; `title` is the group of an invitation, or else the person. */
  async answerWaiting(title: string, answer: "Accept" | "Decline") {
    await this.widget("Waiting for you").getByRole("button", { name: `${answer}: ${title}`, exact: true }).click();
  }

  /** The window with everything that waits (a sheet on a phone). */
  get waitingList(): Locator {
    return this.page.getByRole("dialog", { name: "Waiting for you" });
  }

  get waitingListRows(): Locator {
    return this.waitingList.getByRole("listitem");
  }

  /** Opens it from the widget's title. */
  async openWaitingList() {
    await this.widget("Waiting for you").getByRole("button", { name: "Waiting for you", exact: true }).click();
    await this.waitingList.waitFor();
  }

  /** Shows only one kind in the open list, or everything; `name` with the count, e.g. "Events (1)". */
  async filterWaitingList(name: string) {
    await this.waitingList.getByRole("button", { name, exact: true }).click();
  }

  /** Accepts or declines an item in the open list. */
  async answerInWaitingList(title: string, answer: "Accept" | "Decline") {
    await this.waitingList.getByRole("button", { name: `${answer}: ${title}`, exact: true }).click();
  }

  async closeWaitingList() {
    await this.page.keyboard.press("Escape");
    await this.waitingList.waitFor({ state: "hidden" });
  }

  /** A total of the Splits widget. */
  splitsTotal(name: "You owe" | "You are owed"): Locator {
    return this.widget("Splits").getByRole("group", { name });
  }

  /** A person's row in the Splits widget, shown once the widget is high enough. */
  splitsPerson(username: string, debt: "You pay" | "Pays you"): Locator {
    return this.widget("Splits").getByRole("link", { name: new RegExp(`${username}.*${debt}`) });
  }

  /** The link in a widget's header to the whole list, shown while the list does not fit. */
  allLink(name: string): Locator {
    return this.widget(name).getByRole("link", { name: /^all \(\d+\)$/i });
  }

  /** Opens a widget's ⋮ menu; outside edit mode only the Budget widgets have one. */
  async openWidgetMenu(name: string) {
    await this.widget(name).getByRole("button", { name: `Options of the widget ${name}` }).click();
  }

  /** Picks a size in the open menu of a widget. */
  sizeOption(size: "Small" | "Medium" | "Large"): Locator {
    return this.page.getByRole("menuitemradio", { name: size });
  }

  /** Changes a widget's size from its menu; only in edit mode. */
  async resizeWidget(name: string, size: "Small" | "Medium" | "Large") {
    await this.openWidgetMenu(name);
    await this.sizeOption(size).click();
    await this.sizeOption(size).waitFor({ state: "hidden" });
  }

  /** Answers the question about leaving with unsaved changes. */
  async answerLeaving(answer: "Stay on Page" | "Discard Changes") {
    await this.leaveDialog.getByRole("button", { name: answer }).click();
    await this.leaveDialog.waitFor({ state: "hidden" });
  }

  /** A widget's width on the screen, for `expect.poll`. */
  async widthOf(name: string) {
    return (await this.widget(name).boundingBox())?.width ?? 0;
  }

  /** Any other entry of the open menu. */
  menuItem(name: string): Locator {
    return this.page.getByRole("menuitem", { name });
  }

  async closeMenu() {
    await this.page.keyboard.press("Escape");
  }

  /** Opens the list of widgets from the bar; only in edit mode. */
  async openAddWidget() {
    await this.editBar.getByRole("button", { name: "Add a widget" }).click();
    await this.addWidgetWindow.waitFor();
  }

  /** Closes the list without picking anything. */
  async closeAddWidget() {
    await this.page.keyboard.press("Escape");
    await this.addWidgetWindow.waitFor({ state: "hidden" });
  }

  /** Picks a widget in the open list, which closes it. */
  async pickWidget(name: string) {
    await this.addWidgetWindow.getByRole("button", { name }).click();
    await this.addWidgetWindow.waitFor({ state: "hidden" });
  }

  async removeAction(name: string) {
    await this.editedActions.getByRole("button", { name: `Remove: ${name}` }).click();
  }

  /** Picks an action in the list opened by "+ Action", which closes it. */
  async addAction(name: string) {
    await this.addActionButton.click();
    await this.addActionWindow.getByRole("button", { name }).click();
    await this.addActionWindow.waitFor({ state: "hidden" });
  }

  /** The handle of an action in edit mode: dragged, or clicked for its menu. */
  actionHandle(name: string): Locator {
    return this.editedActions.getByRole("button", { name: `Change the position of: ${name}` });
  }

  /** Takes back the last step of edit mode. */
  async undo() {
    await this.editBar.getByRole("button", { name: "Undo" }).click();
  }

  /** Drops all changes and leaves edit mode. */
  async cancel() {
    await this.editBar.getByRole("button", { name: "Cancel" }).click();
    await this.heading.waitFor();
  }

  /** Saves and leaves edit mode. */
  async done() {
    await this.editBar.getByRole("button", { name: "Done" }).click();
    await this.heading.waitFor();
  }

  /** The message shown after a widget is removed. */
  removedToast(name: string): Locator {
    return this.page.getByRole("listitem").filter({ hasText: `Removed: ${name}` });
  }

  /** Scrolls the page down with the wheel; an open menu locks the scroll until it has closed. */
  async scrollDown() {
    await expect(async () => {
      await this.page.mouse.wheel(0, 2000);
      expect(await this.page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    }).toPass();
  }

  /** "Try again" in a widget that could not be loaded. */
  async retry(name: string) {
    await this.widget(name).getByRole("button", { name: "Try again" }).click();
  }

  /** Unlocks the Budget from a locked widget, without remembering the device. */
  async unlockBudget(widget: string, passphrase: string) {
    await this.widget(widget).getByRole("button", { name: "Unlock" }).click();
    await this.unlockDialog.getByLabel("Budget passphrase").fill(passphrase);
    await this.unlockDialog.getByRole("button", { name: "Unlock" }).click();
  }

  /** The eye in the header of an unlocked Budget widget. */
  hideAmountsButton(widget: string): Locator {
    return this.widget(widget).getByRole("button", { name: "Hide amounts" });
  }

  /** A link of a widget: its title or the button of an empty one. */
  widgetLink(widget: string, name: string): Locator {
    return this.widget(widget).getByRole("link", { name, exact: true });
  }

  /** A category in the Budget Summary's list of the largest ones; opens its transactions. */
  budgetCategory(name: string): Locator {
    return this.widget("Budget").getByRole("region", { name: "Largest categories" }).getByRole("link", { name });
  }

  /** The donut of a large Budget Summary, from five rows. */
  get budgetDonut(): Locator {
    return this.widget("Budget").getByLabel(/^Spending by category/);
  }

  /** The totals of the Budget Summary: balance, income, expenses; each followed by its change when the previous month has transactions. */
  get budgetTotals(): Locator {
    return this.widget("Budget").getByRole("definition");
  }

  /** A limit in the Planner widget, by its category. */
  plannerLimit(category: string): Locator {
    return this.widget("Planner").getByRole("list", { name: "Limits" }).getByRole("link", { name: category });
  }

  /** An upcoming recurring expense in the Planner widget. */
  plannerRecurring(payee: string): Locator {
    return this.widget("Planner").getByRole("list", { name: "Upcoming recurring" }).getByRole("link", { name: payee });
  }

  /** Drags a widget with the mouse by whole cells, from the middle of its header. Only in edit mode. */
  async dragWidget(name: string, columns: number, rows: number) {
    await this.corner(name).waitFor();
    const box = await this.boxOf(this.widget(name));
    await this.dragWithMouse({ x: box.x + box.width / 2, y: box.y + 24 }, columns, rows);
  }

  /** Stretches a widget from its corner by whole cells. Only in edit mode. */
  async stretchWidget(name: string, columns: number, rows: number) {
    const box = await this.boxOf(this.corner(name));
    await this.dragWithMouse({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, columns, rows);
  }

  /** The corner a widget is stretched from; there once widgets can be dragged. */
  corner(name: string): Locator {
    return this.widget(name).locator("[data-stretch]");
  }

  /** The middle of a widget's title link, outside edit mode. */
  async titleOf(name: string) {
    return this.middleOfBox(await this.boxOf(this.widget(name).getByRole("link", { name, exact: true })));
  }

  /** The middle and width of a widget as it stands now, also under a finger, where it is a little larger. */
  async middleOf(name: string) {
    const box = await this.widget(name).boundingBox();
    if (!box) throw new Error("Not on the page");
    return this.middleOfBox(box);
  }

  scrollTop() {
    return this.page.evaluate(() => window.scrollY);
  }

  private middleOfBox({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
    return { x: x + width / 2, y: y + height / 2, width };
  }

  /** Where it stands once it has stopped gliding there. */
  private async boxOf(locator: Locator) {
    await (await locator.elementHandle())?.waitForElementState("stable");
    const box = await locator.boundingBox();
    if (!box) throw new Error("Not on the page");
    return box;
  }

  private async dragWithMouse(from: { x: number; y: number }, columns: number, rows: number) {
    const cell = await this.boxOf(this.page.locator("[data-cell]").first());
    // With the gap of the desktop grid
    const to = { x: from.x + columns * (cell.width + 16), y: from.y + rows * (cell.height + 16) };
    await this.page.mouse.move(from.x, from.y);
    await this.page.mouse.down();
    await this.page.mouse.move(to.x, to.y, { steps: 10 });
    await this.page.mouse.up();
  }
}
