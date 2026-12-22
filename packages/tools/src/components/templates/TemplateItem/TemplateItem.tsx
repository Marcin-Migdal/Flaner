import React from "react";
import { Pencil, Trash2 } from "lucide-react";
import { DropdownMenuItem } from "@flaner/ui-components";
import type { FilamentTemplate } from "../../../api/templates";
import { useToolsTranslations } from "../../../hooks";
import { resolveColorHex } from "../../../utils/filamentCatalog";
import { filamentLabel, filamentName, filamentTypeLabel } from "../../../utils/filamentNames";
import { formatGrams } from "../../../utils/weight";
import { FilamentRow } from "../../FilamentRow";

type TemplateItemProps = {
  template: FilamentTemplate;
  /** Spools on the shelf made from this template. */
  spoolCount: number;
  onAddSpool: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export const TemplateItem: React.FC<TemplateItemProps> = ({ template, spoolCount, onAddSpool, onEdit, onDelete }) => {
  const { t, i18n } = useToolsTranslations();

  return (
    <FilamentRow
      colorHex={resolveColorHex(template)}
      name={filamentTypeLabel(t, template)}
      meta={`${filamentName(t, "colors", template.colorName)} · ${formatGrams(template.defaultWeight, i18n.language)}`}
      metaExtra={t("spooler.templates.spoolCount", { count: spoolCount })}
      subject={filamentLabel(t, template)}
      addLabel={t("spooler.spools.addSpool")}
      addShortLabel={t("spooler.spools.addSpoolShort")}
      onAdd={onAddSpool}
      menu={
        <>
          <DropdownMenuItem onClick={onEdit}>
            <Pencil />
            {t("spooler.templates.editTemplate")}
          </DropdownMenuItem>
          <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={onDelete}>
            <Trash2 />
            {t("spooler.templates.deleteTemplate")}
          </DropdownMenuItem>
        </>
      }
    />
  );
};

export default TemplateItem;
