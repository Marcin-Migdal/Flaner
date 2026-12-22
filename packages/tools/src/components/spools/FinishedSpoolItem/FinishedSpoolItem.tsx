import React from "react";
import { History, Trash2 } from "lucide-react";
import { DropdownMenuItem } from "@flaner/ui-components";
import type { FilamentSpool } from "../../../api/spools";
import { useToolsTranslations } from "../../../hooks";
import { resolveColorHex } from "../../../utils/filamentCatalog";
import { filamentTypeLabel } from "../../../utils/filamentNames";
import { FilamentRow } from "../../FilamentRow";

type FinishedSpoolItemProps = {
  spool: FilamentSpool;
  onClone: () => void;
  onDelete: () => void;
  onViewHistory: () => void;
};

export const FinishedSpoolItem: React.FC<FinishedSpoolItemProps> = ({ spool, onClone, onDelete, onViewHistory }) => {
  const { t, i18n } = useToolsTranslations();
  const finished = spool.finishedAt
    ? t("spooler.spools.finishedOn", { date: new Date(spool.finishedAt).toLocaleDateString(i18n.language) })
    : t("spooler.spools.finished");

  return (
    <FilamentRow
      colorHex={resolveColorHex(spool)}
      name={spool.name}
      meta={`${filamentTypeLabel(t, spool)} · ${finished}`}
      subject={spool.name}
      addLabel={t("spooler.spools.addSame")}
      addShortLabel={t("spooler.spools.addSameShort")}
      onAdd={onClone}
      menu={
        <>
          <DropdownMenuItem onClick={onViewHistory}>
            <History />
            {t("spooler.spools.printHistory")}
          </DropdownMenuItem>
          <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={onDelete}>
            <Trash2 />
            {t("spooler.spools.deleteSpool")}
          </DropdownMenuItem>
        </>
      }
    />
  );
};

export default FinishedSpoolItem;
