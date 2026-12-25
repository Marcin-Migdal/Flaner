import type { QuickActionFormProps } from "@flaner/shared/types";
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, EmptyState, LoadingFallback } from "@flaner/ui-components";
import { Suspense, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { lazyProvider } from "../../../../../../mf";
import type { FormQuickAction } from "../../../../../../quickActionRegistry";
import { QuickActionErrorBoundary } from "./QuickActionErrorBoundary";
import { quickActionFormStyles as styles } from "./QuickActionForm.styles";

type QuickActionFormHostProps = Required<QuickActionFormProps> & {
  action: FormQuickAction;
  /** Closed before the form was there: the next opening loads it anew */
  onDismiss: () => void;
};

/** Loads the app's form when mounted. Until it is there, or when it failed, Start shows its own dialog instead. */
export const QuickActionForm = ({ action, open, onOpenChange, onDismiss }: QuickActionFormHostProps) => {
  const { t } = useTranslation("common");
  // A lazy component remembers its failure, so trying again takes a new one
  const load = () => lazyProvider<QuickActionFormProps>(action.app, action.module);
  const [{ attempt, Form }, setLoaded] = useState(() => ({ attempt: 0, Form: load() }));

  const renderDialog = (content: ReactNode) => (
    <Dialog open={open} onOpenChange={onDismiss}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(action.labelKey)}</DialogTitle>
        </DialogHeader>
        {content}
      </DialogContent>
    </Dialog>
  );

  return (
    <QuickActionErrorBoundary
      key={attempt}
      operation={action.id}
      fallback={renderDialog(
        <EmptyState
          role="alert"
          title={t("start.quickActions.loadFailed")}
          action={
            <Button variant="outline" onClick={() => setLoaded({ attempt: attempt + 1, Form: load() })}>
              {t("start.quickActions.tryAgain")}
            </Button>
          }
        />,
      )}
    >
      <Suspense fallback={renderDialog(<LoadingFallback className={styles.loading} />)}>
        <Form open={open} onOpenChange={onOpenChange} />
      </Suspense>
    </QuickActionErrorBoundary>
  );
};
