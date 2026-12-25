import type { QuickActionFormProps } from "@flaner/shared/types";
import { useMemo } from "react";
import type { SpoolInput } from "../../api/spools";
import { useGetTemplatesQuery } from "../../hooks/api/query/useGetTemplatesQuery";
import { useToolsTranslations } from "../../hooks/useToolsTranslations";
import { QUICK_ACTIONS_META } from "../../utils/startQueryMeta";
import { SpoolFormModal, type SpoolFormTarget } from "../spools/modals/SpoolFormModal";
import { SpoolerUnavailable } from "../SpoolerUnavailable";

type AddSpoolFormProps = QuickActionFormProps & {
  /** The spool that replaces one a print has just emptied */
  prefill?: SpoolInput;
};

/** The quick action "Add a spool" on Start (loaded by core through the `./AddSpoolForm` expose). */
export const AddSpoolForm = ({ open = false, onOpenChange, prefill }: AddSpoolFormProps) => {
  const { t } = useToolsTranslations();
  // Disabled while closed, so every opening asks again
  const query = useGetTemplatesQuery({ meta: QUICK_ACTIONS_META, enabled: open });
  const templates = query.data;
  // Stable while open: the form loads its values anew with every new target
  const target = useMemo((): SpoolFormTarget => (prefill ? { mode: "clone", prefill } : { mode: "add" }), [prefill]);

  if (!templates?.length) {
    return (
      <SpoolerUnavailable
        open={open}
        onOpenChange={onOpenChange}
        title={t("spooler.spools.addSpool")}
        query={query}
        reason={t("quickActions.noTemplate")}
      />
    );
  }

  return <SpoolFormModal target={open ? target : null} onClose={() => onOpenChange?.(false)} templates={templates} />;
};

export default AddSpoolForm;
