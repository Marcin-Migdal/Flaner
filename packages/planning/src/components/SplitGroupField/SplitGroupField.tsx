import { OverflowTooltip, Select, type SelectOption } from "@flaner/ui-components";
import type { SplitGroup } from "../../api/splits";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { splitGroupFieldStyles as styles } from "./SplitGroupField.styles";

type SplitGroupFieldProps = {
  /** In the order of the list */
  groups: SplitGroup[];
  value: string | undefined;
  onPick: (groupId: string) => void;
};

/** Chooses the split group a form on Start is about; in Splits itself the page has already chosen it. */
export const SplitGroupField = ({ groups, value, onPick }: SplitGroupFieldProps) => {
  const { t } = usePlanningTranslations();
  const options = groups.map(({ id, name }): SelectOption => ({ value: id, label: name }));

  return (
    <Select
      label={t("quickActions.splitGroup")}
      placeholder={t("quickActions.pickSplitGroup")}
      options={options}
      value={options.find((option) => option.value === value) ?? null}
      // Choosing the chosen one again is no change
      onChange={(option) => option && option.value !== value && onPick(option.value)}
      isSearchable={options.length > 8}
      formatOptionLabel={({ label }) => (
        <OverflowTooltip content={label}>
          <span className={styles.name}>{label}</span>
        </OverflowTooltip>
      )}
    />
  );
};
