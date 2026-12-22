import { type Locator, type Page } from "@playwright/test";

const THEME_NAMES = { light: /^(light|jasny)$/i, dark: /^(dark|ciemny)$/i };
const LANGUAGE_NAMES = { pl: "Polski", en: "English" };

export class SettingsPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly usernameInput: Locator;
  /** The "Unsaved changes" bar: there only while the name or the photo differs from the saved one. */
  readonly unsavedBar: Locator;
  readonly saveButton: Locator;
  readonly undoButton: Locator;
  readonly signOutButton: Locator;
  /** Asks before leaving or signing out with unsaved changes. */
  readonly leaveDialog: Locator;
  readonly savedMessage: Locator;
  readonly usernameTakenError: Locator;
  readonly photo: Locator;
  readonly cropPhotoButton: Locator;
  readonly removePhotoButton: Locator;
  readonly cropDialog: Locator;
  readonly wrongFileError: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole("heading", { level: 1, name: /^(settings|ustawienia)$/i });
    this.usernameInput = page.getByRole("textbox", { name: /^(username|nazwa użytkownika)$/i });
    this.unsavedBar = page.getByRole("region", { name: /^(unsaved changes|niezapisane zmiany)$/i });
    this.saveButton = this.unsavedBar.getByRole("button", { name: /^(save|zapisz)$/i });
    this.undoButton = this.unsavedBar.getByRole("button", { name: /^(undo|cofnij)$/i });
    // In the page: the account menu has its own sign-out
    this.signOutButton = page.getByRole("main").getByRole("button", { name: /^(sign out|wyloguj)$/i });
    this.leaveDialog = page.getByRole("dialog", { name: /^(unsaved changes|niezapisane zmiany)$/i });
    this.savedMessage = page.getByText(/settings updated successfully|zostały pomyślnie zaktualizowane/i);
    this.usernameTakenError = page.getByText(/this username is already taken|zajęta/i);
    this.photo = page.getByRole("img", { name: /^(profile picture|zdjęcie profilowe)$/i });
    this.cropPhotoButton = page.getByRole("button", { name: /^(adjust image crop|dostosuj kadr obrazu)$/i });
    this.removePhotoButton = page.getByRole("button", { name: /^(remove photo|usuń zdjęcie)$/i });
    this.cropDialog = page.getByRole("dialog", { name: /^(adjust photo|dostosuj zdjęcie)$/i });
    this.wrongFileError = page.getByText(/is not an image|nie jest obrazem/i);
  }

  async goto() {
    await this.page.goto("/settings");
    await this.heading.waitFor({ state: "visible" });
  }

  themeOption(theme: "light" | "dark"): Locator {
    return this.page.getByRole("radio", { name: THEME_NAMES[theme] });
  }

  languageOption(language: "pl" | "en"): Locator {
    return this.page.getByRole("radio", { name: LANGUAGE_NAMES[language] });
  }

  /** The radio itself is visually hidden: a person clicks its label. */
  async chooseTheme(theme: "light" | "dark") {
    await this.page.getByText(THEME_NAMES[theme]).click();
  }

  async chooseLanguage(language: "pl" | "en") {
    await this.page.getByText(LANGUAGE_NAMES[language], { exact: true }).click();
  }

  async changeUsername(username: string) {
    await this.usernameInput.fill(username);
    await this.saveButton.click();
  }

  /** Picks a file with the photo button, as a person does. */
  async choosePhoto(file: string | { name: string; mimeType: string; buffer: Buffer }) {
    const chooser = this.page.waitForEvent("filechooser");
    await this.page.getByRole("button", { name: /^(add photo|change photo|dodaj zdjęcie|zmień zdjęcie)$/i }).click();
    await (await chooser).setFiles(file);
  }

  async applyCrop() {
    await this.cropDialog.getByRole("button", { name: /^(apply|zastosuj)$/i }).click();
    await this.cropDialog.waitFor({ state: "hidden" });
  }
}
