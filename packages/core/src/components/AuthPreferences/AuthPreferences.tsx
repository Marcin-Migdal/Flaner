import { useTheme } from "@flaner/shared/hooks";
import { Button } from "@flaner/ui-components";
import { Globe, SunMoon } from "lucide-react";
import { useTranslation } from "react-i18next";

/**
 * Language and theme switches of the signed-out pages. They change only this device's page: a signed-in user's own
 * language and theme (from the profile) replace them after sign-in.
 */
export function AuthPreferences() {
  const { t, i18n } = useTranslation("auth");
  const { isDark, setTheme } = useTheme();
  const isPolish = i18n.language.startsWith("pl");

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="sm"
        aria-label={t("preferences.language", { language: t("preferences.languageName") })}
        onClick={() => i18n.changeLanguage(isPolish ? "en" : "pl")}
      >
        <Globe aria-hidden="true" />
        {t("preferences.languageCode")}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t(isDark ? "preferences.lightTheme" : "preferences.darkTheme")}
        onClick={() => setTheme(isDark ? "light" : "dark")}
      >
        <SunMoon aria-hidden="true" />
      </Button>
    </div>
  );
}

export default AuthPreferences;
