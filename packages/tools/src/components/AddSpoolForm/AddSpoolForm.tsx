import type { QuickActionFormProps } from "@flaner/shared/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@flaner/ui-components";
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
  const { data: templates, error, fetchStatus } = useGetTemplatesQuery({ meta: QUICK_ACTIONS_META });
  // Stable while open: the form loads its values anew with every new target
  const target = useMemo((): SpoolFormTarget => (prefill ? { mode: "clone", prefill } : { mode: "add" }), [prefill]);

  if (!templates && error) throw error;

  if (!templates?.length) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("spooler.spools.addSpool")}</DialogTitle>
          </DialogHeader>
          <SpoolerUnavailable fetchStatus={fetchStatus} reason={t("quickActions.noTemplate")} />
        </DialogContent>
      </Dialog>
    );
  }

  return <SpoolFormModal target={open ? target : null} onClose={() => onOpenChange?.(false)} templates={templates} />;
};

export default AddSpoolForm;
