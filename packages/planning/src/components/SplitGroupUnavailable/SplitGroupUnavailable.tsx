import { cn } from "@flaner/shared/utils";
import { buttonVariants, EmptyState, LoadingFallback } from "@flaner/ui-components";
import { CloudOff, Wallet } from "lucide-react";
import { Link } from "react-router";
import { useIsOnline } from "../../hooks/useIsOnline";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { splitGroupUnavailableStyles as styles } from "./SplitGroupUnavailable.styles";

type SplitGroupUnavailableProps = {
  /** The answer is here: the user has no split groups */
  isMissing: boolean;
};

/** In place of a form on Start that needs a split group: still loading, not available offline, or none yet. */
export const SplitGroupUnavailable = ({ isMissing }: SplitGroupUnavailableProps) => {
  const { t } = usePlanningTranslations();
  const isOnline = useIsOnline();

  // Offline, no split groups may only mean that none are saved on this device
  if (!isOnline) return <EmptyState icon={<CloudOff aria-hidden="true" />} title={t("quickActions.offline")} />;
  if (!isMissing) return <LoadingFallback className={styles.loading} />;
  return (
    <EmptyState
      icon={<Wallet aria-hidden="true" />}
      title={t("quickActions.noSplitGroup")}
      action={
        <Link to="/planning/splits" className={cn(buttonVariants({ variant: "outline" }))}>
          {t("quickActions.goToSplits")}
        </Link>
      }
    />
  );
};
