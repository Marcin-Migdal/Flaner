import { useMemo } from "react";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";

/** Writes a share (1 = the whole) as a whole percent. */
export const usePercentFormatter = () => {
  const { i18n } = usePlanningTranslations();
  return useMemo(() => {
    const { format } = new Intl.NumberFormat(i18n.language, { style: "percent" });
    return (share: number) => format(share);
  }, [i18n.language]);
};
