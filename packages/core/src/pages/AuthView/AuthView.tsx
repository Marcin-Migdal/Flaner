import { useAuth } from "@flaner/shared/context";
import type { LanguageType } from "@flaner/shared/types";
import { cn, toast } from "@flaner/shared/utils";
import { Button, FormTextField, GoogleIcon } from "@flaner/ui-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { FirebaseError } from "firebase/app";
import { CalendarDays, PiggyBank, Wallet } from "lucide-react";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { AuthPreferences } from "../../components/AuthPreferences";
import { VerifyEmailCard } from "../../components/VerifyEmailCard";
import { authViewStyles as styles } from "./AuthView.styles";
import { getLoginSchema, getSignUpSchema, type LoginFormData, type SignUpFormData } from "../../utils/schemas";

export function AuthView() {
  const [isSignUp, setIsSignUp] = useState(false);
  // Sign-up sends the verification email: the card then counts down before the next one
  const [emailJustSent, setEmailJustSent] = useState(false);
  const { signInWithGoogleUser, signInWithEmailUser, signUpWithEmailUser, unverifiedEmail } = useAuth();
  const { t, i18n } = useTranslation("auth");
  // New accounts and the verification email use the language the login page is shown in
  const language: LanguageType = i18n.language.startsWith("pl") ? "pl" : "en";

  const loginForm = useForm<LoginFormData>({
    resolver: zodResolver(getLoginSchema(t)),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const signUpForm = useForm<SignUpFormData>({
    resolver: zodResolver(getSignUpSchema(t)),
    defaultValues: {
      username: "",
      email: "",
      password: "",
    },
  });

  const onLogin = async (data: LoginFormData) => {
    try {
      await signInWithEmailUser(data.email, data.password);
    } catch (err) {
      // Expected auth errors map to form errors; anything else is reported (global window error handler)
      if (!(err instanceof FirebaseError)) {
        reportError(err);
        toast.failure(t("errors.loginFailed"));
        return;
      }

      if (
        err.code === "auth/invalid-credential" ||
        err.code === "auth/user-not-found" ||
        err.code === "auth/wrong-password"
      ) {
        loginForm.setError("email", { type: "manual", message: t("errors.invalidCredentials") });
        loginForm.setError("password", { type: "manual", message: t("errors.invalidCredentials") });
      } else if (err.code === "auth/too-many-requests") {
        loginForm.setError("email", { type: "manual", message: t("errors.tooManyRequests") });
      } else {
        reportError(err);
        toast.failure(t("errors.loginFailed"));
      }
    }
  };

  const onSignUp = async (data: SignUpFormData) => {
    // Set before the call: the card replaces the form as soon as the account exists
    setEmailJustSent(true);
    try {
      await signUpWithEmailUser(data.email, data.password, data.username, language);
    } catch (err) {
      setEmailJustSent(false);
      // Expected auth errors map to form errors; anything else is reported (global window error handler)
      if (!(err instanceof FirebaseError)) {
        reportError(err);
        toast.failure(t("errors.registrationFailed"));
        return;
      }

      if (err.code === "app/username-already-in-use") {
        signUpForm.setError("username", { type: "manual", message: t("errors.usernameInUse") });
      } else if (err.code === "auth/email-already-in-use") {
        signUpForm.setError("email", { type: "manual", message: t("errors.emailInUse") });
      } else if (err.code === "auth/weak-password") {
        signUpForm.setError("password", { type: "manual", message: t("errors.weakPassword") });
      } else if (err.code === "auth/invalid-email") {
        signUpForm.setError("email", { type: "manual", message: t("errors.invalidEmail") });
      } else {
        reportError(err);
        toast.failure(t("errors.registrationFailed"));
      }
    }
  };

  const onGoogleSignIn = async () => {
    try {
      await signInWithGoogleUser(language);
    } catch (err) {
      reportError(err);
      toast.failure(t("errors.googleFailed"));
    }
  };

  const toggleMode = () => {
    setIsSignUp(!isSignUp);
    loginForm.reset();
    signUpForm.reset();
  };

  const header = isSignUp
    ? { title: t("signUpTitle"), subtitle: t("signUpSubtitle") }
    : { title: t("signInTitle"), subtitle: t("signInSubtitle") };

  return (
    <div className={styles.root}>
      <AuthPitch />

      <div className={styles.main}>
        <div className={styles.topBar}>
          <Wordmark className="md:hidden" />
          <AuthPreferences />
        </div>

        <main className={styles.content}>
          {unverifiedEmail ? (
            <VerifyEmailCard email={unverifiedEmail} language={language} justSent={emailJustSent} />
          ) : (
            <>
              <div className={styles.header}>
                <h1 className={styles.title}>{header.title}</h1>
                <p className={styles.subtitle}>{header.subtitle}</p>
              </div>

              <Button onClick={onGoogleSignIn} type="button" size="xl" variant="outline" className="w-full">
                <GoogleIcon />
                {t("googleButton")}
              </Button>

              <p className={styles.divider}>{t("or")}</p>

              {isSignUp ? (
                <FormProvider {...signUpForm}>
                  <form key="signup-form" onSubmit={signUpForm.handleSubmit(onSignUp)} className={styles.form} noValidate>
                    <FormTextField name="username" label={t("usernameLabel")} placeholder={t("usernamePlaceholder")} />
                    <FormTextField name="email" type="email" label={t("emailLabel")} placeholder={t("emailPlaceholder")} />
                    <FormTextField
                      name="password"
                      type="password"
                      label={t("passwordLabel")}
                      placeholder={t("passwordPlaceholderSignUp")}
                    />
                    <Button type="submit" size="xl" className="mt-1 w-full" isBusy={signUpForm.formState.isSubmitting}>
                      {t("signUpButton")}
                    </Button>
                  </form>
                </FormProvider>
              ) : (
                <FormProvider {...loginForm}>
                  <form key="login-form" onSubmit={loginForm.handleSubmit(onLogin)} className={styles.form} noValidate>
                    <FormTextField name="email" type="email" label={t("emailLabel")} placeholder={t("emailPlaceholder")} />
                    <FormTextField
                      name="password"
                      type="password"
                      label={t("passwordLabel")}
                      placeholder={t("passwordPlaceholderLogin")}
                    />
                    <Button type="submit" size="xl" className="mt-1 w-full" isBusy={loginForm.formState.isSubmitting}>
                      {t("signInButton")}
                    </Button>
                  </form>
                </FormProvider>
              )}

              <p className={styles.toggle}>
                {isSignUp ? t("toggleSignInText") : t("toggleSignUpText")}{" "}
                <button onClick={toggleMode} type="button" className={styles.toggleButton}>
                  {isSignUp ? t("signInButton") : t("signUpButton")}
                </button>
              </p>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function Wordmark({ className }: { className?: string }) {
  return (
    <div className={cn(styles.wordmark, className)}>
      <img src="/flaner-icon.svg" alt="" className={styles.wordmarkIcon} />
      <span className={styles.wordmarkText}>FLANER</span>
    </div>
  );
}

const FEATURES = [
  { key: "calendar", icon: <CalendarDays aria-hidden="true" /> },
  { key: "splits", icon: <Wallet aria-hidden="true" /> },
  { key: "budget", icon: <PiggyBank aria-hidden="true" /> },
] as const;

/** Desktop only: what Flaner is for, next to the form. */
function AuthPitch() {
  const { t } = useTranslation("auth");
  return (
    <aside className={styles.pitch}>
      <Wordmark />
      <div className={styles.pitchBody}>
        <p className={styles.headline}>{t("pitch.headline")}</p>
        <ul className={styles.features}>
          {FEATURES.map(({ key, icon }) => (
            <li key={key} className={styles.feature}>
              <span className={styles.featureIcon}>{icon}</span>
              <span>
                <span className={styles.featureTitle}>{t(`pitch.${key}.title`)}</span>
                <span className={styles.featureDescription}>{t(`pitch.${key}.description`)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

export default AuthView;
