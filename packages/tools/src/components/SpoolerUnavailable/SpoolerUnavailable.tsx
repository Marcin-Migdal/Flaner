import { cn } from "@flaner/shared/utils";
import { buttonVariants, EmptyState, LoadingFallback } from "@flaner/ui-components";
import type { FetchStatus } from "@tanstack/react-query";
import { CloudOff, Disc3 } from "lucide-react";
import { Link } from "react-router";
import { useToolsTranslations } from "../../hooks/useToolsTranslations";
import { spoolerUnavailableStyles as styles } from "./SpoolerUnavailable.styles";

type SpoolerUnavailableProps = {
  /** Of the query for what the form needs; `idle` when the answer is that there is none */
  fetchStatus: FetchStatus;
  /** What to do first, when there is none */
  reason: string;
};

/** In place of a form on Start that needs a spool or a template: still loading, not available offline, or none yet. */
export const SpoolerUnavailable = ({ fetchStatus, reason }: SpoolerUnavailableProps) => {
  const { t } = useToolsTranslations();

  if (fetchStatus === "paused") return <EmptyState icon={<CloudOff aria-hidden="true" />} title={t("quickActions.offline")} />;
  if (fetchStatus === "fetching") return <LoadingFallback className={styles.loading} />;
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
