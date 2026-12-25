import type { MfeName } from "@flaner/shared/constants";
import { cn } from "@flaner/shared/utils";
import {
  Button,
  buttonVariants,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Skeleton,
} from "@flaner/ui-components";
import { ChevronDown } from "lucide-react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { QUICK_ACTIONS, type FormQuickAction, type QuickAction } from "../../../../quickActionRegistry";
import { QuickActionCheck } from "./components/QuickActionCheck";
import { QuickActionForm } from "./components/QuickActionForm";
import { ReasonTooltip } from "./components/ReasonTooltip";
import { quickActionButtonVariants, quickActionsStyles as styles } from "./QuickActions.styles";
import { useFittingCount } from "./useFittingCount";

/** Why actions cannot be used now, by the module of their check */
type Reasons = Record<string, string | undefined>;

type QuickActionsRowProps = { actions: QuickAction[]; reasons: Reasons; onOpenForm: (action: FormQuickAction) => void };

const QuickActionsRow = ({ actions, reasons, onOpenForm }: QuickActionsRowProps) => {
  const { t } = useTranslation("common");
  const { ref, fittingCount } = useFittingCount(actions.length);
  const hasMore = fittingCount < actions.length;

  const getReason = (action: FormQuickAction) => (action.check ? reasons[action.check] : undefined);

  const renderContent = ({ Icon, labelKey }: QuickAction) => (
    <>
      <Icon aria-hidden="true" />
      {t(labelKey)}
    </>
  );

  return (
    <div role="group" aria-label={t("start.quickActions.label")} className={styles.clip}>
      <div ref={ref} data-slot="quick-actions-row" className={styles.row}>
        {actions.map((action, index) => {
          const isShown = index < fittingCount;
          const className = quickActionButtonVariants({ isShown });
          if ("path" in action) {
            return (
              <Link
                key={action.id}
                to={action.path}
                aria-hidden={!isShown}
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), className)}
              >
                {renderContent(action)}
              </Link>
            );
          }
          const reason = getReason(action);
          return (
            <ReasonTooltip key={action.id} reason={reason} side="bottom">
              <Button
                variant="outline"
                size="lg"
                aria-hidden={!isShown}
                aria-disabled={!!reason || undefined}
                className={cn(className, styles.greyedOut)}
                onClick={() => !reason && onOpenForm(action)}
              >
                {renderContent(action)}
              </Button>
            </ReasonTooltip>
          );
        })}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="lg"
              aria-hidden={!hasMore}
              className={quickActionButtonVariants({ isShown: hasMore })}
            >
              {t("start.quickActions.more")}
              <ChevronDown aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {actions.slice(fittingCount).map((action) => {
              if ("path" in action) {
                return (
                  <DropdownMenuItem key={action.id} asChild className={styles.menuItem}>
                    <Link to={action.path}>{renderContent(action)}</Link>
                  </DropdownMenuItem>
                );
              }
              const reason = getReason(action);
              return (
                <ReasonTooltip key={action.id} reason={reason}>
                  {/* Not `disabled`: Radix would skip it, and nobody would learn why */}
                  <DropdownMenuItem
                    aria-disabled={!!reason || undefined}
                    className={cn(styles.menuItem, styles.greyedOut)}
                    onSelect={() => onOpenForm(action)}
                  >
                    {renderContent(action)}
                  </DropdownMenuItem>
                </ReasonTooltip>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
};

type QuickActionsProps = {
  /** In order; one missing from the catalogue is not drawn */
  ids: string[];
  /** The ids are not known yet */
  isLoading?: boolean;
};

/** The strip above the widgets: one row, what does not fit is under "More". Nothing to show, no strip. */
export const QuickActions = ({ ids, isLoading = false }: QuickActionsProps) => {
  // Kept after the form closes, so it can play its closing animation
  const [form, setForm] = useState<{ action: FormQuickAction; isOpen: boolean } | null>(null);
  const actions = ids.flatMap((id) => QUICK_ACTIONS.find((action) => action.id === id) ?? []);

  const [reasons, setReasons] = useState<Reasons>({});
  const reportReason = useCallback(
    (module: string, reason: string | undefined) => setReasons((current) => ({ ...current, [module]: reason })),
    [],
  );
  // Only the actions that are shown are checked; those with the same check share it
  const checks = new Map(
    actions.flatMap((action): [string, MfeName][] => ("check" in action && action.check ? [[action.check, action.app]] : [])),
  );

  return (
    <>
      {isLoading && <Skeleton className={styles.skeleton} />}
      {!isLoading && actions.length > 0 && (
        <QuickActionsRow
          // Other actions are other buttons to measure
          key={actions.map(({ id }) => id).join()}
          actions={actions}
          reasons={reasons}
          onOpenForm={(action) => setForm({ action, isOpen: true })}
        />
      )}
      {!isLoading &&
        [...checks].map(([module, app]) => (
          <QuickActionCheck key={module} app={app} module={module} onReasonChange={reportReason} />
        ))}
      {form && (
        <QuickActionForm
          key={form.action.id}
          action={form.action}
          open={form.isOpen}
          onOpenChange={(isOpen) => setForm({ ...form, isOpen })}
          onDismiss={() => setForm(null)}
        />
      )}
    </>
  );
};
