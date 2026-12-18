import { useAuth } from "@flaner/shared/context";
import type { LanguageType } from "@flaner/shared/types";
import { toast } from "@flaner/shared/utils";
import { Button } from "@flaner/ui-components";
import { FirebaseError } from "firebase/app";
import { MailCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { verifyEmailCardStyles as styles } from "./VerifyEmailCard.styles";

export const RESEND_COOLDOWN_SECONDS = 60;

type VerifyEmailCardProps = {
  email: string;
  language: LanguageType;
  /** An email has just been sent (right after sign-up): the resend button starts counting down. */
  justSent?: boolean;
};

export function VerifyEmailCard({ email, language, justSent = false }: VerifyEmailCardProps) {
  const { resendVerificationEmail, confirmEmailVerification, signOutUser } = useAuth();
  const { t } = useTranslation("auth");
  const [cooldown, setCooldown] = useState(justSent ? RESEND_COOLDOWN_SECONDS : 0);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  // Coming back from the email (another tab or app) lets the user in without a click
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      confirmEmailVerification().catch(reportError);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [confirmEmailVerification]);

  const onConfirm = async () => {
    setIsConfirming(true);
    try {
      if (!(await confirmEmailVerification())) toast.failure(t("verifyEmail.notConfirmed"));
    } catch (error) {
      reportError(error);
      toast.failure(t("errors.loginFailed"));
    } finally {
      setIsConfirming(false);
    }
  };

  const onResend = async () => {
    setIsResending(true);
    try {
      await resendVerificationEmail(language);
      toast.success(t("verifyEmail.resent"));
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      reportError(error);
      const tooMany = error instanceof FirebaseError && error.code === "auth/too-many-requests";
      toast.failure(t(tooMany ? "verifyEmail.tooManyRequests" : "verifyEmail.resendFailed"));
    } finally {
      setIsResending(false);
    }
  };

  return (
    <section aria-labelledby="verify-email-title" className={styles.root}>
      <span className={styles.icon}>
        <MailCheck aria-hidden="true" />
      </span>
      <div className={styles.header}>
        <h1 id="verify-email-title" className={styles.title}>
          {t("verifyEmail.title")}
        </h1>
        <p className={styles.description}>{t("verifyEmail.description", { email })}</p>
      </div>

      <Button type="button" size="xl" className="w-full" onClick={onConfirm} isBusy={isConfirming}>
        {t("verifyEmail.confirmButton")}
      </Button>

      <Button
        type="button"
        size="xl"
        variant="outline"
        className="w-full"
        onClick={onResend}
        isBusy={isResending}
        disabled={cooldown > 0}
      >
        {cooldown > 0 ? t("verifyEmail.resendCooldown", { seconds: cooldown }) : t("verifyEmail.resendButton")}
      </Button>

      <button type="button" onClick={signOutUser} className={styles.useAnother}>
        {t("verifyEmail.useAnotherAccount")}
      </button>
    </section>
  );
}

export default VerifyEmailCard;
