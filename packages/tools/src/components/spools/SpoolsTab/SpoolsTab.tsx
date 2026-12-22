import React, { useState } from "react";
import { Disc3, Plus } from "lucide-react";
import { Button, Card, ConfirmationPopup, EmptyState } from "@flaner/ui-components";
import type { FilamentSpool, RecordUsageResult } from "../../../api/spools";
import {
  useMarkSpoolAsFinishedMutation,
  useUndoLastPrintMutation,
  useDeleteSpoolMutation,
  useToolsTranslations,
} from "../../../hooks";
import { isSameName } from "../../../utils/filamentCatalog";
import { nextSpoolPrefill } from "../../../utils/spoolLifecycle";
import { ListPanel } from "../../ListPanel";
import { StartFromTemplate } from "../../StartFromTemplate";
import { SpoolItem } from "../SpoolItem";
import { FinishedSpoolItem } from "../FinishedSpoolItem";
import type { SpoolFormTarget } from "../modals/SpoolFormModal";
import { QuickUsageModal } from "../modals/QuickUsageModal";
import { SpoolHistoryModal } from "../modals/SpoolHistoryModal";
import { CloneSpoolPromptModal } from "../modals/CloneSpoolPromptModal";
import { spoolsTabStyles as styles } from "./SpoolsTab.styles";

type SpoolsTabProps = {
  spools: FilamentSpool[];
  /** Show only this material on the shelf; `null`: every one. */
  material: string | null;
  hasTemplates: boolean;
  onOpenForm: (target: SpoolFormTarget) => void;
  onAddTemplate: () => void;
};

export const SpoolsTab: React.FC<SpoolsTabProps> = ({ spools, material, hasTemplates, onOpenForm, onAddTemplate }) => {
  const { t } = useToolsTranslations();

  const [deletingSpool, setDeletingSpool] = useState<FilamentSpool | null>(null);

  // Quick Usage States
  const [usageSpool, setUsageSpool] = useState<FilamentSpool | null>(null);

  // History Modal State
  // By id, so the open modal shows the live spool (e.g. its weight after an undo)
  const [historySpoolId, setHistorySpoolId] = useState<string | null>(null);
  const historySpool = spools.find((spool) => spool.id === historySpoolId);

  // Undo Last Print Confirm State
  const [undoLastSpoolConfirm, setUndoLastSpoolConfirm] = useState<FilamentSpool | null>(null);

  // Manual finish confirm State
  const [manualFinishSpool, setManualFinishSpool] = useState<FilamentSpool | null>(null);

  // A print emptied a spool: the transaction result, offered as the next spool
  const [runOut, setRunOut] = useState<RecordUsageResult | null>(null);

  // Mutations
  const markAsFinishedMutation = useMarkSpoolAsFinishedMutation({
    onSuccess: () => setManualFinishSpool(null),
  });

  const undoLastPrintMutation = useUndoLastPrintMutation({
    onSuccess: () => setUndoLastSpoolConfirm(null),
  });

  const deleteSpoolMutation = useDeleteSpoolMutation({
    onSuccess: () => setDeletingSpool(null),
  });

  const activeSpools = spools.filter((s) => !s.isFinished);
  const shelfSpools = material === null ? activeSpools : activeSpools.filter((s) => isSameName(s.material, material));
  const finishedSpools = spools.filter((s) => s.isFinished);

  const openClone = (spool: FilamentSpool, carryover: number) =>
    onOpenForm({ mode: "clone", prefill: nextSpoolPrefill(spool, carryover) });

  const renderShelf = () => {
    if (activeSpools.length > 0) {
      return (
        <ul className={styles.shelf}>
          {shelfSpools.map((spool) => (
            <li key={spool.id} className={styles.shelfItem}>
              <SpoolItem
                spool={spool}
                onRecordPrint={() => setUsageSpool(spool)}
                onEdit={() => onOpenForm({ mode: "edit", spool })}
                onMarkFinished={() => setManualFinishSpool(spool)}
                onDelete={() => setDeletingSpool(spool)}
                onViewHistory={() => setHistorySpoolId(spool.id)}
                onUndoLastPrint={() => setUndoLastSpoolConfirm(spool)}
              />
            </li>
          ))}
        </ul>
      );
    }

    if (!hasTemplates) return <StartFromTemplate onAddTemplate={onAddTemplate} />;

    return (
      <Card padding="none">
        <EmptyState
          icon={<Disc3 />}
          title={t("spooler.spools.emptyShelfTitle")}
          description={t("spooler.spools.emptyShelfDescription")}
          action={
            <Button size="lg" onClick={() => onOpenForm({ mode: "add" })}>
              <Plus />
              {t("spooler.spools.addSpool")}
            </Button>
          }
        />
      </Card>
    );
  };

  return (
    <div className={styles.root}>
      {renderShelf()}

      {finishedSpools.length > 0 && (
        <ListPanel title={`${t("spooler.spools.finishedSpools")} · ${finishedSpools.length}`}>
          {finishedSpools.map((spool) => (
            <FinishedSpoolItem
              key={spool.id}
              spool={spool}
              onClone={() => openClone(spool, 0)}
              onDelete={() => setDeletingSpool(spool)}
              onViewHistory={() => setHistorySpoolId(spool.id)}
            />
          ))}
        </ListPanel>
      )}

      {/* Quick Usage Modal */}
      {usageSpool && (
        <QuickUsageModal
          isOpen={!!usageSpool}
          onClose={() => setUsageSpool(null)}
          spool={usageSpool}
          onRunOut={setRunOut}
        />
      )}

      {/* Spool History Modal */}
      {historySpool && (
        <SpoolHistoryModal
          isOpen={!!historySpool}
          onClose={() => setHistorySpoolId(null)}
          spool={historySpool}
        />
      )}

      {/* Clone Spool Prompt Modal */}
      <CloneSpoolPromptModal
        isOpen={!!runOut}
        onClose={() => setRunOut(null)}
        onConfirm={() => runOut && openClone(runOut.spool, runOut.carryover)}
      />

      {/* Delete Spool Confirmation */}
      <ConfirmationPopup
        open={!!deletingSpool}
        onOpenChange={(open) => !open && setDeletingSpool(null)}
        onConfirm={() => deletingSpool && deleteSpoolMutation.mutate(deletingSpool.id)}
        title={t("spooler.spools.deletePromptTitle")}
        description={t("spooler.spools.deletePromptBody")}
        confirmLabel={t("spooler.spools.deleteSpool")}
        cancelLabel={t("spooler.common.cancel")}
        variant="destructive"
        isConfirming={deleteSpoolMutation.isPending}
      />

      {/* Undo Last Print Confirmation */}
      <ConfirmationPopup
        open={!!undoLastSpoolConfirm}
        onOpenChange={(open) => !open && setUndoLastSpoolConfirm(null)}
        onConfirm={() =>
          undoLastSpoolConfirm &&
          undoLastPrintMutation.mutate({ spoolId: undoLastSpoolConfirm.id })
        }
        title={t("spooler.spools.undoConfirmTitle")}
        description={t("spooler.spools.undoLastConfirmMessage")}
        confirmLabel={t("spooler.spools.undoLastPrint")}
        cancelLabel={t("spooler.common.cancel")}
        variant="brand"
        isConfirming={undoLastPrintMutation.isPending}
      />

      {/* Manual Finish Confirmation */}
      <ConfirmationPopup
        open={!!manualFinishSpool}
        onOpenChange={(open) => !open && setManualFinishSpool(null)}
        onConfirm={() =>
          manualFinishSpool && markAsFinishedMutation.mutate(manualFinishSpool.id)
        }
        title={t("spooler.spools.markFinishedTitle")}
        description={t("spooler.spools.markFinishedDesc")}
        confirmLabel={t("spooler.spools.markFinished")}
        cancelLabel={t("spooler.common.cancel")}
        variant="brand"
        isConfirming={markAsFinishedMutation.isPending}
      />
    </div>
  );
};

export default SpoolsTab;
