import type { QuickActionFormProps } from "@flaner/shared/types";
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
 * a spool in the Spooler widget.
 */
export const RecordPrintForm = ({ open = false, onOpenChange, initialSpoolId }: RecordPrintFormProps) => {
  const { t } = useToolsTranslations();
  // Disabled while closed, so every opening asks again
  const query = useGetActiveSpoolsQuery({ meta: SPOOLER_WIDGET_META, enabled: open });
  const [hasStarted, setHasStarted] = useState(false);
  // A new form each time: it starts empty, and a print that is still being saved does not block the next one
  const [openingCount, setOpeningCount] = useState(0);
  const [spoolId, setSpoolId] = useState<string>();
  // As in the Spooler: a print that emptied its spool offers the next one, with the carryover taken from it
  const [runOut, setRunOut] = useState<RecordUsageResult | null>(null);
  const [nextSpool, setNextSpool] = useState<SpoolInput>();

  // The only spool of an old list may not be the only one now, so choosing it waits for the new list
  const isChoosing = open && !hasStarted && !initialSpoolId;
  const spools = isChoosing && query.fetchStatus === "fetching" ? undefined : query.data;

  if (open && !hasStarted && spools?.length) {
    setHasStarted(true);
    setOpeningCount(openingCount + 1);
    // With several, a wrong guess would spoil two weights
    setSpoolId(initialSpoolId ?? (spools.length === 1 ? spools[0].id : undefined));
  }
  if (!open && hasStarted) setHasStarted(false);

  return (
    <>
      {spools?.length ? (
        <QuickUsageModal
          key={openingCount}
          isOpen={open}
          onClose={() => onOpenChange?.(false)}
          spool={spools.find(({ id }) => id === spoolId)}
          onRunOut={setRunOut}
          spoolField={<SpoolField spools={spools} value={spoolId} onPick={setSpoolId} />}
        />
      ) : (
        <SpoolerUnavailable
          open={open}
          onOpenChange={onOpenChange}
          title={t("spooler.spools.recordPrint")}
          query={query}
          reason={t("quickActions.noActiveSpool")}
        />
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
