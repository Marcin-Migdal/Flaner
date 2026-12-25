import type { WidgetProps } from "@flaner/shared/types";
import { cn } from "@flaner/shared/utils";
import { Button, buttonVariants, EmptyState } from "@flaner/ui-components";
import type { QueryMeta } from "@tanstack/react-query";
import { Eye, EyeOff, Lock, PiggyBank } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { LockedBudget, UnlockedBudget } from "../../api/budget";
import { lockBudget, useBudgetSession } from "../../context/BudgetContext";
import { useBudgetAccess } from "../../hooks/useBudgetAccess";
import { setAmountsHidden, useHiddenAmounts } from "../../hooks/useHiddenAmounts";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { BudgetUnlockDialog } from "../BudgetUnlockDialog";
import { budgetWidgetStyles as styles } from "./BudgetWidget.styles";

type LockedStateProps = { locked: LockedBudget; onUnlock: (budget: UnlockedBudget) => void };

const LockedState = ({ locked, onUnlock }: LockedStateProps) => {
  const { t } = usePlanningTranslations();
  const [isUnlocking, setIsUnlocking] = useState(false);
  return (
    <>
      <EmptyState
        size="compact"
        icon={<Lock aria-hidden="true" className={styles.lock} />}
        title={t("budgetWidget.locked")}
        action={
          <Button variant="outline" onClick={() => setIsUnlocking(true)}>
            {t("budget.unlock.submit")}
          </Button>
        }
      />
      {isUnlocking && <BudgetUnlockDialog locked={locked} onUnlock={onUnlock} onClose={() => setIsUnlocking(false)} />}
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
