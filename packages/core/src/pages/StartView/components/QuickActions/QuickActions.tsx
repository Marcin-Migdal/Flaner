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
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { QUICK_ACTIONS, type FormQuickAction, type QuickAction } from "../../../../quickActionRegistry";
import { QuickActionForm } from "./components/QuickActionForm";
import { quickActionButtonVariants, quickActionsStyles as styles } from "./QuickActions.styles";
import { useFittingCount } from "./useFittingCount";

type QuickActionsRowProps = { actions: QuickAction[]; onOpenForm: (action: FormQuickAction) => void };

const QuickActionsRow = ({ actions, onOpenForm }: QuickActionsRowProps) => {
  const { t } = useTranslation("common");
  const { ref, fittingCount } = useFittingCount(actions.length);
  const hasMore = fittingCount < actions.length;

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
          return "path" in action ? (
            <Link
              key={action.id}
              to={action.path}
              aria-hidden={!isShown}
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), className)}
            >
              {renderContent(action)}
            </Link>
          ) : (
            <Button
              key={action.id}
              variant="outline"
              size="lg"
              aria-hidden={!isShown}
              className={className}
              onClick={() => onOpenForm(action)}
            >
              {renderContent(action)}
            </Button>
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
            {actions.slice(fittingCount).map((action) =>
              "path" in action ? (
                <DropdownMenuItem key={action.id} asChild className={styles.menuItem}>
                  <Link to={action.path}>{renderContent(action)}</Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem key={action.id} className={styles.menuItem} onSelect={() => onOpenForm(action)}>
                  {renderContent(action)}
                </DropdownMenuItem>
              ),
            )}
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

  return (
    <>
      {isLoading && <Skeleton className={styles.skeleton} />}
      {!isLoading && actions.length > 0 && (
        <QuickActionsRow
          // Other actions are other buttons to measure
          key={actions.map(({ id }) => id).join()}
          actions={actions}
          onOpenForm={(action) => setForm({ action, isOpen: true })}
        />
      )}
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
