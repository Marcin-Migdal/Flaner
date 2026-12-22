import React from "react";
import { CheckCircle2, EllipsisVertical, History, Pencil, Printer, RotateCcw, Trash2 } from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@flaner/ui-components";
import type { FilamentSpool } from "../../../api/spools";
import { useGetLastSpoolPrintQuery, useToolsTranslations } from "../../../hooks";
import { resolveColorHex } from "../../../utils/filamentCatalog";
import { filamentLabel } from "../../../utils/filamentNames";
import { formatGrams } from "../../../utils/weight";
import { ClampedText } from "../../ClampedText";
import { SpoolDrawing } from "../SpoolDrawing";
import { spoolItemStyles as styles, spoolWeightVariants } from "./SpoolItem.styles";

/** Below this the weight is shown in the warning colour: the spool is about to run out. */
const LOW_WEIGHT_GRAMS = 100;

type SpoolItemProps = {
  spool: FilamentSpool;
  onRecordPrint: () => void;
  onEdit: () => void;
  onMarkFinished: () => void;
  onDelete: () => void;
  onViewHistory: () => void;
  onUndoLastPrint: () => void;
};

export const SpoolItem: React.FC<SpoolItemProps> = ({
  spool,
  onRecordPrint,
  onEdit,
  onMarkFinished,
  onDelete,
  onViewHistory,
  onUndoLastPrint,
}) => {
  const { t, i18n } = useToolsTranslations();
  const { data: lastPrint } = useGetLastSpoolPrintQuery(spool.id);
  const recordLabel = t("spooler.spools.recordPrint");

  return (
    <article aria-label={spool.name} className={styles.root}>
      <SpoolDrawing
        colorHex={resolveColorHex(spool)}
        currentWeight={spool.currentWeight}
        initialWeight={spool.initialWeight}
        className={styles.drawing}
      />

      <div className={styles.menu}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-lg" aria-label={t("spooler.common.moreOptions", { name: spool.name })}>
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={styles.menuContent}>
            <DropdownMenuItem onClick={onViewHistory}>
              <History />
              {t("spooler.spools.printHistory")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onUndoLastPrint} disabled={!lastPrint}>
              <RotateCcw />
              {t("spooler.spools.undoLastPrint")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onEdit}>
              <Pencil />
              {t("spooler.spools.editSpool")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onMarkFinished}>
              <CheckCircle2 />
              {t("spooler.spools.markFinished")}
            </DropdownMenuItem>
            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={onDelete}>
              <Trash2 />
              {t("spooler.spools.deleteSpool")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <span className={spoolWeightVariants({ low: spool.currentWeight < LOW_WEIGHT_GRAMS })}>
        {formatGrams(spool.currentWeight, i18n.language)}
      </span>

      <div className={styles.body}>
        <h2 className={styles.name}>
          <ClampedText>{spool.name}</ClampedText>
        </h2>
        <ClampedText className={styles.filament}>{filamentLabel(t, spool)}</ClampedText>
      </div>

      <Button
        variant="outline"
        size="lg"
        className={styles.record}
        onClick={onRecordPrint}
        aria-label={`${recordLabel}: ${spool.name}`}
      >
        <Printer />
        <span className={styles.wideLabel}>{recordLabel}</span>
        <span className={styles.shortLabel}>{t("spooler.spools.recordPrintShort")}</span>
      </Button>
    </article>
  );
};

export default SpoolItem;
