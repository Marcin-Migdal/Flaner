import type { QuickActionFormProps } from "@flaner/shared/types";
import { cn } from "@flaner/shared/utils";
import {
  Button,
  buttonVariants,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  EmptyState,
  LoadingFallback,
} from "@flaner/ui-components";
import type { FetchStatus } from "@tanstack/react-query";
import { CloudOff, Disc3 } from "lucide-react";
import { Link } from "react-router";
import { useToolsTranslations } from "../../hooks/useToolsTranslations";
import { spoolerUnavailableStyles as styles } from "./SpoolerUnavailable.styles";

type SpoolerUnavailableProps = QuickActionFormProps & {
  /** The form's */
  title: string;
  /** For what the form needs; with no error, `idle` means that there is none */
  query: { fetchStatus: FetchStatus; isError: boolean; refetch: () => unknown };
  /** What to do first, when there is none */
  reason: string;
};

/** In place of a form on Start that needs a spool or a template: loading, not available offline, failed, or none yet. */
export const SpoolerUnavailable = ({ open, onOpenChange, title, query, reason }: SpoolerUnavailableProps) => {
  const { t } = useToolsTranslations();

  const renderContent = () => {
    if (query.fetchStatus === "paused") {
      return <EmptyState icon={<CloudOff aria-hidden="true" />} title={t("quickActions.offline")} />;
    }
    if (query.fetchStatus === "fetching") return <LoadingFallback className={styles.loading} />;
    if (query.isError) {
      return (
        <EmptyState
          role="alert"
          title={t("quickActions.loadFailed")}
          action={
            <Button variant="outline" onClick={() => void query.refetch()}>
              {t("quickActions.tryAgain")}
            </Button>
          }
        />
      );
    }
    return (
      <EmptyState
        icon={<Disc3 aria-hidden="true" />}
        title={reason}
        action={
          <Link to="/tools/spooler" className={cn(buttonVariants({ variant: "outline" }))}>
            {t("spooler.widget.goToSpooler")}
          </Link>
        }
      />
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {renderContent()}
      </DialogContent>
    </Dialog>
  );
};
