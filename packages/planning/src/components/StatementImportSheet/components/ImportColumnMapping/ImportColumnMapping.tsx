import { FormSelect } from "@flaner/ui-components";
import { useId, useMemo } from "react";
import { useFormContext } from "react-hook-form";
import {
  IMPORT_COLUMN_ROLES,
  IMPORT_DATE_FORMATS,
  IMPORT_DECIMAL_SEPARATORS,
  type ImportDateFormat,
} from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import type { ImportSettingsFormData } from "../../../../utils/schemas";
import { pickSampleRows } from "../../../../utils/statementImport";
import { importColumnMappingStyles as styles } from "./ImportColumnMapping.styles";

/** How many of the file's rows the table shows under the columns (picked to fill the most columns). */
const SAMPLE_ROWS = 3;

export type ImportColumnMappingProps = {
  /** Every record of the file, header first. */
  records: string[][];
  /** Rows whose signed amount column is empty: the file needs a debit and credit pair instead. */
  emptyAmounts: number;
};

/**
 * Import wizard, Settings step for a file no bank or template recognizes: one table with the file's columns, a role
 * select under each and the first rows below, then how dates and amounts are written.
 */
export const ImportColumnMapping = ({ records, emptyAmounts }: ImportColumnMappingProps) => {
  const { t } = usePlanningTranslations();
  const {
    formState: { errors },
  } = useFormContext<ImportSettingsFormData>();
  const [header = [], ...rows] = records;
  const titleId = useId();
  const hintId = useId();
  // A file whose first rows are all expenses still shows a credit, so a debit / credit layout is visible
  const samples = pickSampleRows(rows, SAMPLE_ROWS);

  const roleOptions = useMemo(
    () => IMPORT_COLUMN_ROLES.map((role) => ({ value: role, label: t(`budget.import.mapping.roles.${role}`) })),
    [t],
  );
  const dateFormatOptions = useMemo(() => {
    const tokens = {
      YYYY: t("budget.import.mapping.dateTokens.year"),
      MM: t("budget.import.mapping.dateTokens.month"),
      DD: t("budget.import.mapping.dateTokens.day"),
    };
    const sample = { YYYY: "2026", MM: "11", DD: "28" };
    const fill = (format: ImportDateFormat, values: Record<string, string>) =>
      format.replace(/YYYY|MM|DD/g, (token) => values[token] ?? token);
    return IMPORT_DATE_FORMATS.map((format) => ({ value: format, label: `${fill(format, tokens)} (${fill(format, sample)})` }));
  }, [t]);
  const decimalOptions = useMemo(
    () =>
      IMPORT_DECIMAL_SEPARATORS.map((separator) => ({
        value: separator,
        label: t(`budget.import.mapping.decimal.${separator === "," ? "comma" : "dot"}`),
      })),
    [t],
  );
  const columnName = (name: string, index: number) =>
    name.trim() || t("budget.import.mapping.column", { number: index + 1 });

  // A resolver error on an array of registered fields lands on its `root`
  const columnsError = errors.mapping?.columns?.root?.message ?? errors.mapping?.columns?.message;

  return (
    // Named by the title alone: the legend also holds the hint, which describes it
    <fieldset className={styles.root} aria-labelledby={titleId} aria-describedby={hintId}>
      <legend className={styles.legend}>
        <span id={titleId} className={styles.title}>{t("budget.import.mapping.title")}</span>
        <span id={hintId} className={styles.hint}>{t("budget.import.mapping.hint")}</span>
      </legend>

      {/* Scrolls sideways when the file has more columns than fit */}
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              {header.map((name, index) => (
                <th key={index} scope="col" className={styles.headCell}>
                  <span className={styles.columnName}>{columnName(name, index)}</span>
                  <FormSelect<ImportSettingsFormData>
                    name={`mapping.columns.${index}`}
                    aria-label={columnName(name, index)}
                    options={roleOptions}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {samples.map((row, rowIndex) => (
              <tr key={rowIndex} className={styles.row}>
                {header.map((_, index) => (
                  <td key={index} className={styles.cell}>
                    {row[index]?.trim() || "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {columnsError ? (
        <p role="alert" className={styles.error}>
          {columnsError}
        </p>
      ) : (
        emptyAmounts > 0 && (
          <p role="alert" className={styles.error}>
            {t("budget.import.mapping.amountGaps", { count: emptyAmounts })}
          </p>
        )
      )}

      <div className={styles.formats}>
        <FormSelect<ImportSettingsFormData>
          name="mapping.dateFormat"
          label={t("budget.import.mapping.dateFormat")}
          options={dateFormatOptions}
        />
        <FormSelect<ImportSettingsFormData>
          name="mapping.decimalSeparator"
          label={t("budget.import.mapping.decimalSeparator")}
          options={decimalOptions}
        />
      </div>
    </fieldset>
  );
};
