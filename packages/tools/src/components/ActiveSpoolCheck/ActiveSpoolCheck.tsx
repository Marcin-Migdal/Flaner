import type { QuickActionCheckProps } from "@flaner/shared/types";
import { useEffect } from "react";
import { useGetHasActiveSpoolQuery } from "../../hooks/api/query/useGetHasActiveSpoolQuery";
import { useToolsTranslations } from "../../hooks/useToolsTranslations";
import { QUICK_ACTIONS_META } from "../../utils/startQueryMeta";

/** Greys out the quick action "Record a print" without an unfinished spool (loaded by core through the `./ActiveSpoolCheck` expose). */
export const ActiveSpoolCheck = ({ onReasonChange }: QuickActionCheckProps) => {
  const { t } = useToolsTranslations();
  const { data, isFetching } = useGetHasActiveSpoolQuery({ meta: QUICK_ACTIONS_META });
  // An old "no" that is being asked again proves nothing: one may just have been added in the Spooler
  const isMissing = data === false && !isFetching;

  useEffect(() => onReasonChange?.(isMissing ? t("quickActions.noActiveSpool") : undefined), [isMissing, onReasonChange, t]);

  return null;
};

export default ActiveSpoolCheck;
