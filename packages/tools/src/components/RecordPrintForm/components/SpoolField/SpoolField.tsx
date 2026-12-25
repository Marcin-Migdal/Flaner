import { OverflowTooltip, Select, type SelectOption } from "@flaner/ui-components";
import type { FilamentSpool } from "../../../../api/spools";
import { useToolsTranslations } from "../../../../hooks/useToolsTranslations";
import { resolveColorHex } from "../../../../utils/filamentCatalog";
import { formatGrams } from "../../../../utils/weight";
import { spoolFieldStyles as styles } from "./SpoolField.styles";

type SpoolFieldProps = {
  /** In the order of the list */
  spools: FilamentSpool[];
  value: string | undefined;
  onPick: (spoolId: string) => void;
};

/** Chooses the spool a print on Start was made from; in the Spooler itself the spool's card has already chosen it. */
export const SpoolField = ({ spools, value, onPick }: SpoolFieldProps) => {
  const { t, i18n } = useToolsTranslations();
  const options = spools.map(({ id, name }): SelectOption => ({ value: id, label: name }));

  return (
    <Select
      label={t("quickActions.spool")}
      placeholder={t("quickActions.pickSpool")}
      options={options}
      value={options.find((option) => option.value === value) ?? null}
      onChange={(option) => option && onPick(option.value)}
      isSearchable={options.length > 8}
      // The room below the field on a phone, where the form is a bottom sheet
      maxMenuHeight={240}
      // Spools often share a name: the colour and the weight tell them apart
      formatOptionLabel={(option) => {
        const spool = spools.find(({ id }) => id === option.value);
        return (
          <span className={styles.option}>
            {spool && <span aria-hidden="true" className={styles.swatch} style={{ backgroundColor: resolveColorHex(spool) }} />}
            <OverflowTooltip content={option.label}>
              <span className={styles.name}>{option.label}</span>
            </OverflowTooltip>
            {spool && <span className={styles.weight}>{formatGrams(spool.currentWeight, i18n.language)}</span>}
          </span>
        );
      }}
    />
  );
};
