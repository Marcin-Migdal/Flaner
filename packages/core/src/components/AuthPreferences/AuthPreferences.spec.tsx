import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createTestI18n, renderWithProviders } from "@flaner/test-utils";
import { AuthPreferences } from "./AuthPreferences";

const i18nInstance = createTestI18n({
  en: {
    auth: {
      "preferences.language": "Language: {{language}}. Change",
      "preferences.languageName": "English",
      "preferences.languageCode": "EN",
      "preferences.lightTheme": "Light theme",
      "preferences.darkTheme": "Dark theme",
    },
  },
  pl: { auth: { "preferences.language": "Język: {{language}}. Zmień", "preferences.languageName": "Polski", "preferences.languageCode": "PL" } },
});

describe("AuthPreferences", () => {
  afterEach(() => document.documentElement.classList.remove("dark"));

  it("switches the page between English and Polish", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AuthPreferences />, { i18nInstance, user: null });

    await user.click(screen.getByRole("button", { name: "Language: English. Change" }));
    expect(i18nInstance.language).toBe("pl");

    await user.click(screen.getByRole("button", { name: "Język: Polski. Zmień" }));
    expect(i18nInstance.language).toBe("en");
  });

  it("switches the page theme", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AuthPreferences />, { i18nInstance, user: null });

    await user.click(screen.getByRole("button", { name: "Dark theme" }));
    expect(document.documentElement).toHaveClass("dark");

    await user.click(await screen.findByRole("button", { name: "Light theme" }));
    expect(document.documentElement).not.toHaveClass("dark");
  });
});
