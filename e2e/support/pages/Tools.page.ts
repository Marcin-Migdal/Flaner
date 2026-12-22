import { expect, type Page, type Locator } from "@playwright/test";

export class ToolsPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly spoolsTab: Locator;
  readonly templatesTab: Locator;
  readonly settingsButton: Locator;
  readonly loadError: Locator;
  /** The only thing a new user sees: add the first template. */
  readonly startHeading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole("heading", { level: 1, name: "Spooler" });
    this.spoolsTab = page.getByRole("tab", { name: /spools|szpule/i });
    this.templatesTab = page.getByRole("tab", { name: /templates|szablony/i });
    this.settingsButton = page.getByRole("button", { name: /^(preferences|preferencje)$/i });
    this.startHeading = page.getByRole("heading", { name: /start with a template|zacznij od szablonu/i });
    this.loadError = page.getByText(/failed to load/i);
  }

  spoolCard(name: string): Locator {
    return this.page.getByRole("article", { name });
  }

  private async openSpoolMenu(name: string) {
    await this.spoolCard(name).getByRole("button", { name: /^(more options|więcej opcji)/i }).click();
  }

  async recordPrint(name: string, modelWeight: number) {
    await this.spoolCard(name).getByRole("button", { name: /^(record print|zapisz wydruk)/i }).click();
    const dialog = this.page.getByRole("dialog", { name: /^(record print|zapisz wydruk)$/i });
    await dialog.getByLabel(/model weight|waga modelu/i).fill(String(modelWeight));
    await dialog.getByRole("button", { name: /^(record print|zapisz wydruk)$/i }).click();
  }

  /** Opens the print history of a spool on the shelf and returns its dialog. */
  async openHistory(name: string): Promise<Locator> {
    await this.openSpoolMenu(name);
    await this.page.getByRole("menuitem", { name: /print history|historia wydruków/i }).click();
    return this.page.getByRole("dialog", { name: /print history|historia wydruków/i });
  }

  /** The history's undo buttons: only the last print has one. */
  undoButtons(history: Locator): Locator {
    return history.getByRole("button", { name: /^(undo|cofnij)$/i });
  }

  async undoLastPrint(history: Locator) {
    await this.undoButtons(history).click();
    const confirm = this.page.getByRole("button", { name: /undo last print|cofnij ostatni wydruk/i });
    await confirm.click();
    // While the prompt closes it is still the top layer and would take the next Escape
    await expect(confirm).toHaveCount(0);
  }

  async closeHistory() {
    await this.page.keyboard.press("Escape");
  }

  templateRow(name: string): Locator {
    return this.page.getByRole("listitem").filter({ hasText: name });
  }

  /** Accepts the empty state's one task and returns the template form. */
  async startWithTemplate(): Promise<Locator> {
    await this.page.getByRole("button", { name: /^(add template|dodaj szablon)$/i }).click();
    return this.page.getByRole("dialog", { name: /^(add template|dodaj szablon)$/i });
  }

  /** A spool in the list of finished spools under the shelf. */
  finishedSpool(name: string): Locator {
    return this.page.getByRole("list", { name: /finished spools|zużyte szpule/i }).getByRole("listitem").filter({ hasText: name });
  }

  /** Opens the spool form from a template's row and returns its dialog, filled in from the template. */
  async addSpoolFromTemplate(template: string): Promise<Locator> {
    await this.templatesTab.click();
    await this.templateRow(template)
      .getByRole("button", { name: /^(add spool|dodaj szpulę)/i })
      .click();
    return this.page.getByRole("dialog", { name: /^(add spool|dodaj szpulę)$/i });
  }

  /** The prompt after a print empties a spool: accept it to open the next spool's form, prefilled. */
  async acceptRunOutClone(): Promise<Locator> {
    const prompt = this.page.getByRole("dialog").filter({ hasText: /spool is finished|szpula się skończyła/i });
    await prompt.getByRole("button", { name: /^(add new spool|dodaj nową szpulę)$/i }).click();
    return this.page.getByRole("dialog").filter({ has: this.page.getByRole("heading", { name: /^(add spool|dodaj szpulę)$/i }) });
  }

  spoolFormCurrentWeight(form: Locator): Locator {
    return form.getByLabel(/left now|zostało teraz/i);
  }

  async submitSpoolForm(form: Locator) {
    await form.getByRole("button", { name: /^(add spool|dodaj szpulę)$/i }).click();
  }

  /** Opens the add-template form from the Templates tab and returns its dialog. */
  async openAddTemplate(): Promise<Locator> {
    await this.templatesTab.click();
    await this.page.getByRole("button", { name: /add template|dodaj szablon/i }).first().click();
    return this.page.getByRole("dialog");
  }

  /** Opens the material select of the template form; its options are `role="option"`. */
  async openMaterialSelect(dialog: Locator) {
    await dialog.getByLabel(/^(material|materiał)$/i).click();
  }

  materialOption(name: string): Locator {
    return this.page.getByRole("option", { name });
  }

  async deleteCustomMaterial(name: string) {
    await this.materialOption(name).getByRole("button", { name: /delete this custom material|usuń ten własny materiał/i }).click();
    await this.page.getByRole("dialog").getByRole("button", { name: /^(delete|usuń)$/i }).click();
  }

  async goto() {
    await this.page.goto("/tools/spooler");
    await this.heading.waitFor({ state: "visible" });
  }
}
