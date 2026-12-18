import * as React from "react";
import { Check, CheckCheck, X } from "lucide-react";
import { cn } from "@flaner/shared/utils";
import { Button } from "../ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";
import { ConfirmationPopup } from "../ConfirmationPopup";
import { OverflowTooltip } from "../OverflowTooltip";
import { useUiTranslations } from "../../hooks/useUiTranslations";
import { invitationListStyles as styles } from "./InvitationList.styles";

export type InvitationListProps = Omit<React.ComponentProps<"section">, "children"> & {
  /** What is waiting and how many, e.g. "Received · 3" or "2 people waiting". */
  label: React.ReactNode;
  /** Number of rows: "Accept all" shows from two up, `empty` replaces the list at zero. */
  count: number;
  /** Shown instead of the list when `count` is 0 (usually an `EmptyState`). */
  empty?: React.ReactNode;
  /** Accept every row after a confirmation. Leave out where each item must be checked first (review rows). */
  acceptAll?: {
    onConfirm: () => void;
    isBusy?: boolean;
    title: string;
    description?: React.ReactNode;
    confirmLabel: string;
  };
  children: React.ReactNode;
};

/** The one look of every invitation and request in Flaner: a strip with the count and "Accept all", then `InvitationRow`s. */
export function InvitationList({ label, count, empty, acceptAll, className, children, ...props }: InvitationListProps) {
  const { t } = useUiTranslations();
  const [confirming, setConfirming] = React.useState(false);

  if (count === 0) return <>{empty}</>;

  return (
    <section data-slot="invitation-list" className={cn(styles.root, className)} {...props}>
      <div className={styles.strip}>
        <span className={styles.label}>{label}</span>
        {acceptAll && count >= 2 && (
          <Button variant="ghost" size="sm" isBusy={acceptAll.isBusy} onClick={() => setConfirming(true)}>
            <CheckCheck aria-hidden="true" />
            {t("invitations.acceptAll")}
          </Button>
        )}
      </div>
      <TooltipProvider>
        <ul className={styles.list}>{children}</ul>
      </TooltipProvider>
      {acceptAll && (
        <ConfirmationPopup
          open={confirming}
          onOpenChange={setConfirming}
          title={acceptAll.title}
          description={acceptAll.description}
          confirmLabel={acceptAll.confirmLabel}
          onConfirm={() => {
            setConfirming(false);
            acceptAll.onConfirm();
          }}
        />
      )}
    </section>
  );
}

function IconAction({
  label,
  tooltip,
  className,
  isBusy,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { label: string; tooltip: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* Busy: the spinner takes the icon's place */}
        <Button size="icon-lg" aria-label={label} className={className} isBusy={isBusy} {...props}>
          {!isBusy && children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

export type InvitationActionsProps = {
  /** Who or what the invitation is about: part of the buttons' accessible names. */
  name: string;
  /** `respond`: ✕ declines, ✓ accepts. `sent`: only ✕, which cancels it. `review`: ✕ and "Check", which opens the details. */
  kind: "respond" | "sent" | "review";
  /** Required for `respond` and `sent`; a `review` row without it has only "Check" (it is declined in the details). */
  onDecline?: () => void;
  onAccept?: () => void;
  onReview?: () => void;
  /** The pressed button shows a spinner, the other one is disabled. */
  busy?: "accept" | "decline";
  disabled?: boolean;
};

/** The ✕ / ✓ pair of an invitation, also for a single request shown outside a list (a person in a member list). */
export function InvitationActions({
  name,
  kind,
  onDecline,
  onAccept,
  onReview,
  busy,
  disabled,
}: InvitationActionsProps) {
  const { t } = useUiTranslations();
  const declineKey = kind === "sent" ? "cancel" : "decline";
  return (
    <div className={styles.actions}>
      {onDecline && (
        <IconAction
          variant="ghost"
          label={t(`invitations.${declineKey}Of`, { name })}
          tooltip={t(`invitations.${declineKey}`)}
          isBusy={busy === "decline"}
          disabled={disabled || busy === "accept"}
          onClick={onDecline}
        >
          <X aria-hidden="true" />
        </IconAction>
      )}
      {kind === "respond" && (
        <IconAction
          variant="ghost"
          className={styles.accept}
          label={t("invitations.acceptOf", { name })}
          tooltip={t("invitations.accept")}
          isBusy={busy === "accept"}
          disabled={disabled || busy === "decline"}
          onClick={onAccept}
        >
          <Check aria-hidden="true" />
        </IconAction>
      )}
      {kind === "review" && (
        <Button variant="outline" disabled={disabled || busy !== undefined} onClick={onReview}>
          {t("invitations.review")}
        </Button>
      )}
    </div>
  );
}

export type InvitationRowProps = InvitationActionsProps & {
  /** An `Avatar`, or the tile of a group or an app. */
  leading: React.ReactNode;
  /** One line: who invites, when (or what is happening, e.g. "Accepting…"). */
  meta?: React.ReactNode;
};

/** One invitation in an `InvitationList`; name and meta are clipped with a tooltip. */
export function InvitationRow({ leading, meta, ...actions }: InvitationRowProps) {
  return (
    <li className={styles.row}>
      <span className={styles.leading}>{leading}</span>
      <span className={styles.body}>
        <OverflowTooltip content={actions.name}>
          <span className={styles.name}>{actions.name}</span>
        </OverflowTooltip>
        {meta ? (
          <OverflowTooltip content={meta}>
            <span className={styles.meta}>{meta}</span>
          </OverflowTooltip>
        ) : null}
      </span>
      <InvitationActions {...actions} />
    </li>
  );
}
