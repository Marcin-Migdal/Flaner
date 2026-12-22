import React, { useState } from "react";
import { Printer, RotateCcw } from "lucide-react";
import {
  Button,
  Card,
  ConfirmationPopup,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  EmptyState,
  ListItem,
  Skeleton,
} from "@flaner/ui-components";
import type { FilamentSpool, SpoolPrint } from "../../../../api/spools";
import { resolveColorHex } from "../../../../utils/filamentCatalog";
import { formatGrams } from "../../../../utils/weight";
import {
  useGetSpoolPrintsQuery,
  useUndoLastPrintMutation,
  useToolsTranslations,
} from "../../../../hooks";
import { ListPanel } from "../../../ListPanel";
import { SpoolSummary } from "../../SpoolSummary";
import { spoolHistoryModalStyles as styles } from "./SpoolHistoryModal.styles";

type SpoolHistoryModalProps = {
  isOpen: boolean;
  onClose: () => void;
  spool: FilamentSpool;
};

export const SpoolHistoryModal: React.FC<SpoolHistoryModalProps> = ({
  isOpen,
  onClose,
  spool,
}) => {
  const { t, i18n } = useToolsTranslations();
  const [confirmUndoPrint, setConfirmUndoPrint] = useState<SpoolPrint | null>(null);

  // Newest first
  const { data: prints = [], isLoading, isError } = useGetSpoolPrintsQuery(isOpen ? spool.id : undefined);
  const totalUsed = prints.reduce((sum, print) => sum + print.usedWeight, 0);

  const undoPrintMutation = useUndoLastPrintMutation({
    onSuccess: () => {
      setConfirmUndoPrint(null);
    },
  });

  const grams = (value: number) => formatGrams(value, i18n.language);

  const formatDate = (createdAt: number) => {
    const date = new Date(createdAt);
    if (date.toDateString() !== new Date().toDateString()) return date.toLocaleDateString(i18n.language);
    return t("spooler.history.today", {
      time: date.toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" }),
    });
  };

  const handleConfirmUndo = () => {
    if (confirmUndoPrint) {
      undoPrintMutation.mutate({
        spoolId: spool.id,
        printId: confirmUndoPrint.id,
      });
    }
  };

  const renderPrints = () => {
    if (isLoading) return <Skeleton className={styles.skeleton} />;
    if (isError) return <EmptyState size="sm" title={t("errors.fetchError", { ns: "common" })} />;
    if (prints.length === 0) {
      return (
        <Card padding="none">
          <EmptyState size="sm" icon={<Printer />} title={t("spooler.history.empty")} />
        </Card>
      );
    }
    return (
      <ListPanel
        title={`${t("spooler.history.prints")} · ${prints.length} · ${t("spooler.history.total", { weight: grams(totalUsed) })}`}
      >
        {prints.map((print, index) => (
          <li key={print.id}>
            <ListItem
              variant="plain"
              className={styles.row}
              leading={
                <div className={styles.icon}>
                  <Printer />
                </div>
              }
              title={`−${grams(print.usedWeight)}`}
              description={formatDate(print.createdAt)}
              trailing={
                // Only the last print can be undone
                index === 0 && (
                  <Button
                    variant="outline"
                    size="lg"
                    disabled={undoPrintMutation.isPending}
                    onClick={() => setConfirmUndoPrint(print)}
                  >
                    <RotateCcw />
                    {t("spooler.history.undo")}
                  </Button>
                )
              }
            />
          </li>
        ))}
      </ListPanel>
    );
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("spooler.spools.printHistory")}</DialogTitle>
          </DialogHeader>

          <SpoolSummary
            name={spool.name}
            description={t("spooler.spools.remainingOf", {
              weight: grams(spool.currentWeight),
              total: grams(spool.initialWeight),
            })}
            colorHex={resolveColorHex(spool)}
            currentWeight={spool.currentWeight}
            initialWeight={spool.initialWeight}
          />

          {renderPrints()}
        </DialogContent>
      </Dialog>

      <ConfirmationPopup
        open={!!confirmUndoPrint}
        onOpenChange={(open) => !open && setConfirmUndoPrint(null)}
        onConfirm={handleConfirmUndo}
        title={t("spooler.spools.undoConfirmTitle")}
        description={
          confirmUndoPrint
            ? t("spooler.spools.undoConfirmMessage", { weight: grams(confirmUndoPrint.usedWeight) })
            : ""
        }
        confirmLabel={t("spooler.spools.undoLastPrint")}
        cancelLabel={t("spooler.common.cancel")}
        variant="brand"
        isConfirming={undoPrintMutation.isPending}
      />
    </>
  );
};

export default SpoolHistoryModal;
