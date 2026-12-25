import type { QuickActionCheckProps } from "@flaner/shared/types";
import { useEffect } from "react";
import { useGetHasTemplateQuery } from "../../hooks/api/query/useGetHasTemplateQuery";
import { useToolsTranslations } from "../../hooks/useToolsTranslations";
import { QUICK_ACTIONS_META } from "../../utils/startQueryMeta";

/** Greys out the quick action "Add a spool" without a template (loaded by core through the `./TemplateCheck` expose). */
export const TemplateCheck = ({ onReasonChange }: QuickActionCheckProps) => {
  const { t } = useToolsTranslations();
  const { data, isFetching } = useGetHasTemplateQuery({ meta: QUICK_ACTIONS_META });
  // An old "no" that is being asked again proves nothing: one may just have been added in the Spooler
  const isMissing = data === false && !isFetching;

  useEffect(() => onReasonChange?.(isMissing ? t("quickActions.noTemplate") : undefined), [isMissing, onReasonChange, t]);

  return null;
};

export default TemplateCheck;
