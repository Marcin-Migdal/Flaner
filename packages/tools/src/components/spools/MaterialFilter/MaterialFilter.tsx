import React from "react";
import { OverflowTooltip } from "@flaner/ui-components";
import { filamentName } from "../../../utils/filamentNames";
import { useToolsTranslations } from "../../../hooks";
import { filterChipVariants, materialFilterStyles as styles } from "./MaterialFilter.styles";

export type MaterialCount = {
  material: string;
  count: number;
};

type MaterialFilterProps = {
  materials: MaterialCount[];
  /** `null`: every material. */
  selected: string | null;
  onSelect: (material: string | null) => void;
};

export const MaterialFilter: React.FC<MaterialFilterProps> = ({ materials, selected, onSelect }) => {
  const { t } = useToolsTranslations();

  return (
    <div role="group" aria-label={t("spooler.filter.label")} className={styles.root}>
      <button
        type="button"
        aria-pressed={selected === null}
        onClick={() => onSelect(null)}
        className={filterChipVariants({ selected: selected === null })}
      >
        {t("spooler.filter.all")}
      </button>
      {materials.map(({ material, count }) => {
        const name = filamentName(t, "materials", material);
        return (
          <button
            key={material}
            type="button"
            aria-label={`${name} · ${count}`}
            aria-pressed={selected === material}
            onClick={() => onSelect(material)}
            className={filterChipVariants({ selected: selected === material })}
          >
            <OverflowTooltip content={name}>
              <span className={styles.name}>{name}</span>
            </OverflowTooltip>
            <span className={styles.count}> · {count}</span>
          </button>
        );
      })}
    </div>
  );
};

export default MaterialFilter;
