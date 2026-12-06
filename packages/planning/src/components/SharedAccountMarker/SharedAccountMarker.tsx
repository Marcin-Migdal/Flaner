import { useAuth } from "@flaner/shared/context";
import { cn } from "@flaner/shared/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@flaner/ui-components";
import { Users } from "lucide-react";
import type { BudgetAccount } from "../../api/budget";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { sharedAccountMarkerStyles as styles } from "./SharedAccountMarker.styles";

/** What the tooltip explains: the account in a list, or what sharing means for a dialog's action. */
export type SharedAccountMarkerTip = "account" | "refund" | "recurring" | "delete";

export type SharedAccountMarkerProps = {
  /** Nothing is rendered unless the account is shared. */
  account: BudgetAccount | undefined;
  tip?: SharedAccountMarkerTip;
  /** Static inside another control (a menu item, a row button): a native title and screen-reader text, no tooltip. */
  interactive?: boolean;
  className?: string;
};

/** The Users marker of a Shared account, explained by its tooltip (hover / focus) and accessible name. */
export const SharedAccountMarker = ({ account, ...props }: SharedAccountMarkerProps) =>
  account?.shared ? <Marker account={account} {...props} /> : null;

const Marker = ({
  account,
  tip = "account",
  interactive = true,
  className,
}: SharedAccountMarkerProps & { account: BudgetAccount }) => {
  const { t, i18n } = usePlanningTranslations();
  const { user } = useAuth();

  const names = account.members
    .filter(({ uid, username }) => uid !== user?.uid && username)
    .map(({ username }) => username);
  const text =
    tip === "account"
      ? t("budget.sharedAccount.tips.account", {
          // A member whose profile is gone has no name: they still count as "other members"
          names:
            names.length > 0
              ? new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(names)
              : t("budget.sharedAccount.otherMembers"),
          count: names.length || 2,
        })
      : t(`budget.sharedAccount.tips.${tip}`);
  const icon = <Users aria-hidden="true" />;

  if (!interactive) {
    return (
      // The native title still explains it on hover where a tooltip trigger cannot nest
      <span className={cn(styles.chip, className)} title={text}>
        {icon}
        <span className="sr-only">{text}</span>
      </span>
    );
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" className={cn(styles.chip, styles.focusable, className)} aria-label={text}>
            {icon}
          </button>
        </TooltipTrigger>
        <TooltipContent className={styles.tooltip}>{text}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};
