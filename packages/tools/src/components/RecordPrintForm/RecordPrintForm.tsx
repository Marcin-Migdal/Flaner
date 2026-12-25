import type { QuickActionFormProps } from "@flaner/shared/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@flaner/ui-components";
import { useState } from "react";
import type { RecordUsageResult, SpoolInput } from "../../api/spools";
import { useGetActiveSpoolsQuery } from "../../hooks/api/query/useGetActiveSpoolsQuery";
import { useToolsTranslations } from "../../hooks/useToolsTranslations";
import { nextSpoolPrefill } from "../../utils/spoolLifecycle";
import { SPOOLER_WIDGET_META } from "../../utils/startQueryMeta";
import { AddSpoolForm } from "../AddSpoolForm";
import { SpoolerUnavailable } from "../SpoolerUnavailable";
import { CloneSpoolPromptModal } from "../spools/modals/CloneSpoolPromptModal";
import { QuickUsageModal } from "../spools/modals/QuickUsageModal";
import { SpoolField } from "./components/SpoolField";

export type RecordPrintFormProps = QuickActionFormProps & {
  /** What the Spooler widget fills in: the spool whose button was clicked */
  initialSpoolId?: string;
};

/**
 * "Record a print" on Start: the quick action (loaded by core through the `./RecordPrintForm` expose) and the button at
 * a spool in the Spooler widget. Throws when the spools could not load.
 */
export const RecordPrintForm = ({ open = false, onOpenChange, initialSpoolId }: RecordPrintFormProps) => {
  const { t } = useToolsTranslations();
  const { data, error, fetchStatus } = useGetActiveSpoolsQuery({ meta: SPOOLER_WIDGET_META });
  const [hasStarted, setHasStarted] = useState(false);
  const [spoolId, setSpoolId] = useState<string>();
  // As in the Spooler: a print that emptied its spool offers the next one, with the carryover taken from it
  const [runOut, setRunOut] = useState<RecordUsageResult | null>(null);
  const [nextSpool, setNextSpool] = useState<SpoolInput>();

  // The only spool of an old list may not be the only one now, so choosing it waits for the new list
  const isChoosing = open && !hasStarted && !initialSpoolId;
  const spools = isChoosing && fetchStatus === "fetching" ? undefined : data;

  if (open && !hasStarted && spools?.length) {
    setHasStarted(true);
    // With several, a wrong guess would spoil two weights
    setSpoolId(initialSpoolId ?? (spools.length === 1 ? spools[0].id : undefined));
  }
  if (!open && hasStarted) setHasStarted(false);

  if (!data && error) throw error;

  return (
    <>
      {spools?.length ? (
        <QuickUsageModal
          isOpen={open}
          onClose={() => onOpenChange?.(false)}
          spool={spools.find(({ id }) => id === spoolId)}
          onRunOut={setRunOut}
        >
          <SpoolField spools={spools} value={spoolId} onPick={setSpoolId} />
        </QuickUsageModal>
      ) : (
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("spooler.spools.recordPrint")}</DialogTitle>
            </DialogHeader>
            <SpoolerUnavailable fetchStatus={fetchStatus} reason={t("quickActions.noActiveSpool")} />
          </DialogContent>
        </Dialog>
      )}
      <CloneSpoolPromptModal
        isOpen={!!runOut}
        onClose={() => setRunOut(null)}
        onConfirm={() => runOut && setNextSpool(nextSpoolPrefill(runOut.spool, runOut.carryover))}
      />
      {nextSpool && <AddSpoolForm open onOpenChange={() => setNextSpool(undefined)} prefill={nextSpool} />}
    </>
  );
};

export default RecordPrintForm;
