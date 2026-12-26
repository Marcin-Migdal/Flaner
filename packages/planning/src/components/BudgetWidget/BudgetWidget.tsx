import type { WidgetProps } from "@flaner/shared/types";
import { cn, toast } from "@flaner/shared/utils";
import { Button, buttonVariants, EmptyState } from "@flaner/ui-components";
import type { QueryMeta } from "@tanstack/react-query";
import { Eye, EyeOff, Lock, PiggyBank } from "lucide-react";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Link } from "react-router";
import type { LockedBudget, UnlockedBudget } from "../../api/budget";
import { lockBudget, useBudgetSession } from "../../context/BudgetContext";
import { useBudgetAccess } from "../../hooks/useBudgetAccess";
import { setAmountsHidden, useHiddenAmounts } from "../../hooks/useHiddenAmounts";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import type { BudgetUnlockDialogProps } from "../BudgetUnlockDialog";
import { budgetWidgetStyles as styles } from "./BudgetWidget.styles";

type LockedStateProps = { locked: LockedBudget; onUnlock: (budget: UnlockedBudget) => void };

const LockedState = ({ locked, onUnlock }: LockedStateProps) => {
  const { t } = usePlanningTranslations();
  // The form and its validation are heavy, so the dialog loads on click, not with every widget
  const [UnlockDialog, setUnlockDialog] = useState<ComponentType<BudgetUnlockDialogProps> | null>(null);
  const [isLoadingDialog, setIsLoadingDialog] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const openDialog = async () => {
    setIsLoadingDialog(true);
    try {
      const { BudgetUnlockDialog } = await import("../BudgetUnlockDialog");
      setUnlockDialog(() => BudgetUnlockDialog);
    } catch {
      toast.failure(t("budgetWidget.formFailed"));
    } finally {
      setIsLoadingDialog(false);
    }
  };

  return (
    <>
      <EmptyState
        size="compact"
        icon={<Lock aria-hidden="true" className={styles.lock} />}
        title={t("budgetWidget.locked")}
        action={
          <Button ref={buttonRef} variant="outline" isBusy={isLoadingDialog} onClick={() => void openDialog()}>
            {t("budget.unlock.submit")}
          </Button>
        }
      />
      {UnlockDialog && (
        <UnlockDialog
          locked={locked}
          onUnlock={onUnlock}
          onClose={() => setUnlockDialog(null)}
          onCloseAutoFocus={() => buttonRef.current?.focus()}
        />
      )}
    </>
  );
};

const NotSetUp = () => {
  const { t } = usePlanningTranslations();
  return (
    <EmptyState
      size="compact"
      icon={<PiggyBank aria-hidden="true" />}
      title={t("budgetWidget.notSetUp")}
      action={
        <Link to="/planning/budget/summary" className={cn(buttonVariants({ variant: "outline" }))}>
          {t("budgetWidget.setUp")}
        </Link>
      }
    />
  );
};

export type BudgetWidgetProps = Pick<WidgetProps, "skeleton" | "onHeaderChange"> & {
  /** From `budgetWidgetMeta` */
  meta: QueryMeta;
  /** The widget's own content, mounted only while the Budget is unlocked: it may use every query of the Budget */
  children: ReactNode;
};

/**
 * What every Budget widget on Start shares: the locked state with the unlock dialog, "Set up the Budget", and the header
 * of an unlocked one (Hide amounts and Lock budget). Unlike the Budget gate it never starts the recurring sync, which writes.
 */
export const BudgetWidget = ({ meta, skeleton = null, onHeaderChange, children }: BudgetWidgetProps) => {
  const { t } = usePlanningTranslations();
  const { setBudget } = useBudgetSession();
  const access = useBudgetAccess({ meta });
  const areAmountsHidden = useHiddenAmounts();
  const isUnlocked = access.status === "unlocked";

  const rootRef = useRef<HTMLDivElement>(null);
  const takesFocus = useRef(false);

  useEffect(() => {
    if (!isUnlocked) {
      onHeaderChange?.({});
      return;
    }
    onHeaderChange?.({
      button: {
        label: t(areAmountsHidden ? "budgetWidget.showAmounts" : "budgetWidget.hideAmounts"),
        // The button shows how it is now, the menu entry what it does
        icon: areAmountsHidden ? <EyeOff /> : <Eye />,
        menuIcon: areAmountsHidden ? <Eye /> : <EyeOff />,
        onSelect: () => setAmountsHidden(!areAmountsHidden),
      },
      menu: [
        {
          label: t("budget.security.lock.action"),
          icon: <Lock />,
          onSelect: () => {
            takesFocus.current = true;
            void lockBudget();
          },
        },
      ],
    });
  }, [isUnlocked, areAmountsHidden, onHeaderChange, t]);

  // The button of this widget that locked or unlocked it is gone: the focus must not fall back to the top of the page
  useEffect(() => {
    if (!takesFocus.current) return;
    takesFocus.current = false;
    rootRef.current?.focus({ preventScroll: true });
  }, [isUnlocked]);

  const renderContent = () => {
    switch (access.status) {
      case "unlocked":
        return children;
      case "loading":
        return skeleton;
      case "failed":
        throw access.error;
      case "missing":
        return <NotSetUp />;
      case "locked":
        return (
          <LockedState
            key={access.lockCount}
            locked={access.locked}
            onUnlock={(budget) => {
              takesFocus.current = true;
              setBudget(budget);
            }}
          />
        );
    }
  };

  return (
    <div ref={rootRef} tabIndex={-1} className={styles.root}>
      {renderContent()}
    </div>
  );
};
