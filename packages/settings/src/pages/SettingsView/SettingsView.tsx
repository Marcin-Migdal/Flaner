import { useAuth } from "@flaner/shared/context";
import { useIsMobile, useTheme } from "@flaner/shared/hooks";
import type { LanguageType } from "@flaner/shared/types";
import { compressImage, ONE_MB, toast, uploadToCloudinary } from "@flaner/shared/utils";
import {
  Button,
  Card,
  ConfirmationPopup,
  FormImagePicker,
  FormTextField,
  OverflowTooltip,
  PageHeader,
  Separator,
} from "@flaner/ui-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { FirebaseError } from "firebase/app";
import { LogOut, Moon, Settings, Sun } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { SegmentedToggle } from "../../components";
import { useSettingsTranslations, useUnsavedChangesWarning, useUpdateSettingsMutation } from "../../hooks";
import getSettingsSchema, { type SettingsFormData } from "../../utils/schemas/settings-schema";
import { settingsViewStyles as styles } from "./SettingsView.styles";

/** `reset()` inherits the form's `resetOptions`, which keep what the user has changed. */
const REPLACE_EVERYTHING = { keepDirtyValues: false };

type SettingsSectionProps = {
  title: string;
  description: string;
  children: ReactNode;
};

/** Title and description beside the panel, above it on a phone. */
const SettingsSection = ({ title, description, children }: SettingsSectionProps) => (
  <section className={styles.section}>
    <div className={styles.sectionHeader}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      <p className={styles.sectionDesc}>{description}</p>
    </div>
    <Card padding="none" className={styles.panel}>
      {children}
    </Card>
  </section>
);

export function SettingsView() {
  const { user, signOutUser } = useAuth();
  const { t, i18n } = useSettingsTranslations();
  const { isDark, setTheme } = useTheme();
  const isPhone = useIsMobile();
  const formId = useId();
  const profileMutation = useUpdateSettingsMutation();
  // No success toast: the change is already on the screen
  const preferencesMutation = useUpdateSettingsMutation({
    meta: { errorMessageKey: "settings:toasts.notifications.error" },
    // Here, not per `mutate`: those callbacks run only for the latest of several quick changes
    onError: (_error, { darkMode, language }) => {
      if (darkMode !== undefined) setTheme((user?.darkMode ?? true) ? "dark" : "light");
      if (language !== undefined) i18n.changeLanguage(user?.language ?? "pl");
    },
  });
  const [isSignOutAsked, setIsSignOutAsked] = useState(false);
  // A new key remounts the photo field: its file input would ignore the file that was just undone
  const [photoFieldKey, setPhotoFieldKey] = useState(0);

  const settingsForm = useForm<SettingsFormData>({
    resolver: zodResolver(getSettingsSchema(t)),
    defaultValues: { username: "", avatar: null },
    values: user ? { username: user.username || "", avatar: user.avatarUrl || null } : undefined,
    resetOptions: {
      keepDirtyValues: true,
    },
  });

  const {
    handleSubmit,
    reset,
    formState: { isDirty, isSubmitting },
  } = settingsForm;

  const isSaving = profileMutation.isPending || isSubmitting;
  const blocker = useUnsavedChangesWarning(isDirty);

  const handleThemeChange = (theme: "light" | "dark") => {
    setTheme(theme);
    preferencesMutation.mutate({ darkMode: theme === "dark" });
  };

  const handleLanguageChange = (language: LanguageType) => {
    i18n.changeLanguage(language);
    preferencesMutation.mutate({ language });
  };

  const handleUndo = () => {
    reset(undefined, REPLACE_EVERYTHING);
    setPhotoFieldKey((key) => key + 1);
  };

  const onSubmit = async ({ username, avatar }: SettingsFormData) => {
    // Enter in the name field submits also without the bar
    if (!isDirty) return;

    let avatarUrl = "";
    if (avatar instanceof File) {
      try {
        avatarUrl = await uploadToCloudinary(await compressImage(avatar, ONE_MB));
      } catch (err) {
        reportError(err);
        toast.failure(t("notifications.avatarError"));
        return;
      }
    } else if (avatar) {
      avatarUrl = avatar;
    }

    profileMutation.mutate(
      { username, avatarUrl },
      {
        // The saved address, not the file: "Undo" goes back to what is stored
        onSuccess: () => reset({ username, avatar: avatarUrl || null }, REPLACE_EVERYTHING),
        onError: (err) => {
          if (err instanceof FirebaseError && err.code === "app/username-already-in-use") {
            settingsForm.setError("username", { type: "manual", message: t("validation.usernameInUse") });
          }
        },
      },
    );
  };

  const handleStay = () => {
    setIsSignOutAsked(false);
    blocker.reset?.();
  };

  return (
    <div className={styles.root}>
      <PageHeader icon={<Settings />} title={t("title")} />

      <SettingsSection title={t("profile.sectionTitle")} description={t("profile.sectionDesc")}>
        <FormProvider {...settingsForm}>
          {/* Locked while saving: the reset after it would drop what was typed meanwhile */}
          <form id={formId} inert={isSaving} onSubmit={handleSubmit(onSubmit)} className={styles.rows}>
            <div className={styles.photoRow}>
              <div className={styles.identity}>
                <OverflowTooltip content={user?.username}>
                  <p className={styles.identityName}>{user?.username}</p>
                </OverflowTooltip>
                <OverflowTooltip content={user?.email}>
                  <p className={styles.identityEmail}>{user?.email}</p>
                </OverflowTooltip>
              </div>
              <FormImagePicker
                key={photoFieldKey}
                name="avatar"
                variant="row"
                label={t("profile.avatar")}
                description={isPhone ? "" : t("profile.avatarDrop")}
                fallback={user?.username.slice(0, 2).toUpperCase() || "?"}
                maxSize={ONE_MB}
                cropShape="round"
              />
            </div>
            <div className={styles.row}>
              <FormTextField
                name="username"
                label={t("profile.username")}
                placeholder={t("profile.usernamePlaceholder")}
                description={t("profile.usernameHint")}
              />
            </div>
          </form>
        </FormProvider>
      </SettingsSection>

      <Separator className={styles.separator} />

      <SettingsSection title={t("preferences.sectionTitle")} description={t("preferences.sectionDesc")}>
        <div className={styles.rows}>
          <div className={styles.row}>
            <SegmentedToggle
              label={t("preferences.theme")}
              value={isDark ? "dark" : "light"}
              options={[
                { value: "light", label: t("preferences.themes.light"), icon: Sun },
                { value: "dark", label: t("preferences.themes.dark"), icon: Moon },
              ]}
              onChange={handleThemeChange}
            />
          </div>
          <div className={styles.row}>
            <SegmentedToggle
              label={t("preferences.language")}
              value={i18n.language === "en" ? "en" : "pl"}
              options={[
                { value: "pl", label: t("preferences.langs.pl") },
                { value: "en", label: t("preferences.langs.en") },
              ]}
              onChange={handleLanguageChange}
            />
          </div>
        </div>
      </SettingsSection>

      <Separator className={styles.separator} />

      <SettingsSection title={t("account.sectionTitle")} description={t("account.sectionDesc")}>
        <div className={styles.accountRow}>
          <span className={styles.accountLabel}>{t("account.signOut")}</span>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => (isDirty ? setIsSignOutAsked(true) : signOutUser())}
          >
            <LogOut aria-hidden="true" />
            {t("account.signOutAction")}
          </Button>
        </div>
      </SettingsSection>

      {isDirty && (
        <div role="region" aria-label={t("unsavedBar.title")} className={styles.bar}>
          <span className={styles.barTitle}>{t("unsavedBar.title")}</span>
          <Button type="button" variant="ghost" size="lg" disabled={isSaving} onClick={handleUndo}>
            {t("actions.undo")}
          </Button>
          <Button type="submit" form={formId} size="lg" isBusy={isSaving}>
            {t("actions.save")}
          </Button>
        </div>
      )}

      <ConfirmationPopup
        open={isSignOutAsked || blocker.state === "blocked"}
        onOpenChange={(open) => !open && handleStay()}
        title={t("unsavedChanges.title")}
        description={t("unsavedChanges.description")}
        confirmLabel={t("unsavedChanges.discard")}
        cancelLabel={t("unsavedChanges.stay")}
        variant="destructive"
        onConfirm={() => (isSignOutAsked ? signOutUser() : blocker.proceed?.())}
      />
    </div>
  );
}
export default SettingsView;
