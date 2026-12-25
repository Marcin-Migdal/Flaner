import { MFE_NAMES } from "@flaner/shared/constants";
import type { QuickActionCheckProps } from "@flaner/shared/types";
import { useAuth } from "@flaner/shared/context";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { SplitGroup } from "../../api/splits";
import { useGetHasSplitGroupRealtimeQuery } from "../../hooks/api/query";
import { splitKeys } from "../../hooks/api/queryKeys";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";

// A failed check shows nothing: the action stays active
const META = { widget: { id: "quick-actions", remote: MFE_NAMES.PLANNING } };

/**
 * Greys out the quick actions that need a split group (loaded by core through the `./SplitGroupCheck` expose). Uses the
 * split groups when they are already loaded, otherwise asks for a single one.
 */
export const SplitGroupCheck = ({ onReasonChange }: QuickActionCheckProps) => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // Read once: an observer here would put its own options on the Splits widget's query. An empty list may be left from
  // an earlier visit in Splits, so it proves nothing.
  const [isLoaded] = useState(() => !!queryClient.getQueryData<SplitGroup[]>(splitKeys.userGroups(user?.uid ?? ""))?.length);
  const { data: hasGroup } = useGetHasSplitGroupRealtimeQuery({ meta: META, enabled: !isLoaded });
  const isMissing = !isLoaded && hasGroup === false;

  useEffect(() => onReasonChange?.(isMissing ? t("quickActions.noSplitGroup") : undefined), [isMissing, onReasonChange, t]);

  return null;
};

export default SplitGroupCheck;
