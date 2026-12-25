import * as React from "react";
import { Check, CheckCheck, X } from "lucide-react";
import { cn } from "@flaner/shared/utils";
import { Button } from "../ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";
import { ConfirmationPopup } from "../ConfirmationPopup";
import { OverflowTooltip } from "../OverflowTooltip";
import { useUiTranslations } from "../../hooks/useUiTranslations";
import {
  invitationActionsVariants,
  invitationListStyles as styles,
  invitationRowVariants,
  invitationTextVariants,
} from "./InvitationList.styles";

export { INVITATION_ROW_HEIGHT } from "./InvitationList.styles";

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

/** `list`: a row of an `InvitationList`. On a dashboard widget `compact` (3rem high) and, where it is narrow, `stacked` (6rem, the actions under the text). */
export type InvitationLayout = "list" | "compact" | "stacked";

export type InvitationActionsProps = {
  /** Who or what the invitation is about: part of the buttons' accessible names. */
  name: string;
  /** `respond`: ✕ declines, ✓ accepts. `sent`: only ✕, which cancels it. `review`: ✕ and "Check", which opens the details. */
  kind: "respond" | "sent" | "review";
  /** Required for `respond` and `sent`; a `review` row without it has only "Check" (it is declined in the details). */
  onDecline?: () => void;
  onAccept?: () => void;
  onReview?: () => void;
  /** In place of "Check" on a `review` button, e.g. "Vote". */
  reviewLabel?: string;
  /** The pressed button shows a spinner, the other one is disabled. */
  busy?: "accept" | "decline";
  disabled?: boolean;
  /** See `InvitationRow`. */
  layout?: InvitationLayout;
};

/** The ✕ / ✓ pair of an invitation, also for a single request shown outside a list (a person in a member list). */
export function InvitationActions({
  name,
  kind,
  onDecline,
  onAccept,
  onReview,
  reviewLabel,
  busy,
  disabled,
  layout = "list",
}: InvitationActionsProps) {
  const { t } = useUiTranslations();
  const declineKey = kind === "sent" ? "cancel" : "decline";
  return (
    <div className={invitationActionsVariants({ layout })}>
      {onDecline && (
        <IconAction
          variant={layout === "stacked" ? "outline" : "ghost"}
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
          {reviewLabel ?? t("invitations.review")}
        </Button>
      )}
    </div>
  );
}

export type InvitationRowProps = InvitationActionsProps & {
  /** An `Avatar`, or the tile of a group or an app. Not shown when `stacked`. */
  leading: React.ReactNode;
  /** A sum right after the name, never clipped; the buttons name it too. */
  amount?: string;
  /** One line: who invites, when (or what is happening, e.g. "Accepting…"). */
  meta?: React.ReactNode;
  /** Makes everything but the actions open the details: a link element, whose children the row replaces, e.g. `<Link to="…" />`. */
  link?: React.ReactElement<{ className?: string; children?: React.ReactNode }>;
};

/** One invitation in an `InvitationList` or a widget; name and meta are clipped with a tooltip. */
export function InvitationRow({ leading, amount, meta, link, ...actions }: InvitationRowProps) {
  const { name, layout = "list" } = actions;
  // One tooltip for the whole link, which is what gets the keyboard focus
  const clipped = (content: React.ReactNode, text: React.ReactElement<React.HTMLAttributes<HTMLElement>>) =>
    link ? text : <OverflowTooltip content={content}>{text}</OverflowTooltip>;

  const text = (
    <>
      {layout !== "stacked" && <span className={styles.leading}>{leading}</span>}
      <span className={styles.body}>
        <span className={styles.title}>
          {clipped(name, <span className={styles.name}>{name}</span>)}
          {amount && <span className={styles.amount}>{amount}</span>}
        </span>
        {meta ? clipped(meta, <span className={styles.meta}>{meta}</span>) : null}
      </span>
    </>
  );
  const className = invitationTextVariants({ layout });

  return (
    <li className={invitationRowVariants({ layout })}>
      {link ? (
        <OverflowTooltip
          content={
            <>
              {name} {amount}
              {meta ? <> · {meta}</> : null}
            </>
          }
        >
          {React.cloneElement(link, { className: cn(className, styles.link) }, text)}
        </OverflowTooltip>
      ) : (
        <span className={className}>{text}</span>
      )}
      <InvitationActions {...actions} name={amount ? `${name} ${amount}` : name} />
    </li>
  );
}
