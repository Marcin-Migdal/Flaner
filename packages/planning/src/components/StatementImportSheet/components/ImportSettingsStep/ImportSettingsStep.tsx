import { useCurrencyOptions } from "@flaner/shared/hooks";
import {
  Button,
  FormSelect,
  FormTextField,
  HelpTooltip,
  Select,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@flaner/ui-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Check, ChevronLeft, ChevronRight, FileText, Info } from "lucide-react";
import { useEffect, useId, useMemo } from "react";
import { FormProvider, useController, useForm, useWatch, type Control } from "react-hook-form";
import type { BudgetAccount, ImportTemplate } from "../../../../api/budget";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import {
  countFileAccountRows,
  findImportTemplate,
  importTemplateKey,
  isStatementTransactionRow,
  maskFileAccount,
  STATEMENT_BANKS,
  countEmptyAmounts,
  detectDateFormat,
  detectDecimalSeparator,
  validateImportColumns,
} from "../../../../utils/statementImport";
import {
  CUSTOM_MAPPING,
  getImportSettingsSchema,
  SKIP_FILE_ACCOUNT,
  TEMPLATE_NAME_MAX_LENGTH,
  type ImportSettingsFormData,
} from "../../../../utils/schemas";
import { blankMapping, readImportRows, resolveImportSource, NEW_TEMPLATE_FILE_ACCOUNT } from "../../importSource";
import type { ImportFile } from "../../types";
import { ImportColumnMapping } from "../ImportColumnMapping";
import { importSettingsStepStyles as styles } from "./ImportSettingsStep.styles";

type SelectOption = { value: string; label: string };

/** How many of the file's rows the date format and decimal separator are detected from. */
const DETECT_ROWS = 20;

export type ImportSettingsStepProps = {
  file: ImportFile;
  accounts: BudgetAccount[];
  /** The user's saved import templates. */
  templates: ImportTemplate[];
  /** `mapping` defaults to every column ignored. */
  defaultValues: Partial<ImportSettingsFormData>;
  /** The preselected target of a bank account (remembered mapping, else the main account for a one-account file). */
  defaultTarget: (fileAccount: string, isOnlyAccount: boolean) => string;
  /** The preview is being built. */
  isBusy: boolean;
  /** Why the preview could not be built. */
  error: string | null;
  onBack: () => void;
  onSubmit: (settings: ImportSettingsFormData) => void;
};

/**
 * Import wizard, Settings step: bank or import template (detected from the header, can be changed) or a column
 * mapping for any other CSV, the target of each bank account of the file (one account: a Flaner account; several:
 * a Flaner account each or skipped) and fallback currency.
 */
export const ImportSettingsStep = ({
  file,
  accounts,
  templates,
  defaultValues,
  defaultTarget,
  isBusy,
  error,
  onBack,
  onSubmit,
}: ImportSettingsStepProps) => {
  const { t } = usePlanningTranslations();
  const fileAccountsTitleId = useId();
  const currencyOptions = useCurrencyOptions();
  const header = useMemo(() => file.records[0] ?? [], [file.records]);
  const methods = useForm<ImportSettingsFormData>({
    resolver: zodResolver(getImportSettingsSchema(t)),
    defaultValues: { mapping: blankMapping(header), ...defaultValues },
  });
  const { control, getValues, setValue } = methods;

  const bank = useWatch({ control, name: "bank" });
  const mapping = useWatch({ control, name: "mapping" });
  const source = useMemo(
    () => (bank ? resolveImportSource({ bank, mapping }, header, templates) : null),
    [bank, mapping, header, templates],
  );
  const rows = useMemo(() => readImportRows(source, file.records), [source, file.records]);
  const readCount = rows.filter(isStatementTransactionRow).length;
  // The file's bank accounts with their row counts, in file order. A template-read file without an account number
  // column has exactly one, keyed by the template (a new mapping's by a placeholder, so typing its name doesn't reset
  // the target); with one, its rows without a number keep that key
  const templateAccount =
    source?.kind === "template" ? (source.isNew ? NEW_TEMPLATE_FILE_ACCOUNT : importTemplateKey(source.template.name)) : null;
  const fileAccounts = useMemo(() => {
    if (source?.kind !== "template" || !templateAccount) return countFileAccountRows(rows);
    if (!source.template.columns.includes("account") || readCount === 0) return new Map([[templateAccount, readCount]]);
    const ownKey = importTemplateKey(source.template.name);
    return new Map(
      [...countFileAccountRows(rows)].map(([fileAccount, count]) => [fileAccount === ownKey ? templateAccount : fileAccount, count]),
    );
  }, [source, templateAccount, readCount, rows]);
  const isMultiAccount = fileAccounts.size > 1;
  // Rows of a mapped file with no account number are listed under the template's own key
  const accountLabel = (fileAccount: string) =>
    fileAccount === templateAccount ? t("budget.import.settings.noFileAccount") : maskFileAccount(fileAccount);

  // Mapping a column fills in how it is written: the date format and the decimal separator its first rows show
  // (left as they are when the rows are ambiguous); a change by hand afterwards stays until the columns change again
  // Keyed by the roles, not the array: a new array (e.g. after the separator is changed by hand) is no change
  const columnsKey = mapping?.columns.join("|");
  useEffect(() => {
    const mappedColumns = getValues("mapping.columns");
    if (bank !== CUSTOM_MAPPING || !mappedColumns) return;
    const samples = file.records.slice(1, 1 + DETECT_ROWS);
    const valuesOf = (roles: string[]) =>
      mappedColumns.flatMap((role, index) => (roles.includes(role) ? samples.map((row) => row[index] ?? "") : []));
    const dateFormat = detectDateFormat(valuesOf(["date"]));
    if (dateFormat) setValue("mapping.dateFormat", dateFormat);
    const decimalSeparator = detectDecimalSeparator(valuesOf(["amount", "debit", "credit"]));
    if (decimalSeparator) setValue("mapping.decimalSeparator", decimalSeparator);
  }, [bank, columnsKey, file.records, getValues, setValue]);

  // A (re)chosen bank reads the file again: its bank accounts get their preselected targets
  useEffect(() => {
    const listed = [...fileAccounts.keys()];
    const current = getValues("fileAccounts") ?? [];
    if (listed.length === current.length && listed.every((fileAccount, index) => current[index]?.fileAccount === fileAccount)) {
      return;
    }
    setValue(
      "fileAccounts",
      listed.map((fileAccount) => ({ fileAccount, target: defaultTarget(fileAccount, listed.length === 1) })),
    );
  }, [fileAccounts, defaultTarget, getValues, setValue]);

  const bankOptions = useMemo(
    () => [
      {
        label: t("budget.import.settings.banksGroup"),
        options: STATEMENT_BANKS.map((option) => ({ value: option, label: t(`budget.import.banks.${option}`) })),
      },
      ...(templates.length > 0
        ? [
            {
              label: t("budget.import.settings.templatesGroup"),
              options: templates.map(({ name }) => ({ value: importTemplateKey(name), label: name })),
            },
          ]
        : []),
      { label: t("budget.import.settings.otherGroup"), options: [{ value: CUSTOM_MAPPING, label: t("budget.import.settings.customMapping") }] },
    ],
    [t, templates],
  );
  const isRecognized = file.bank !== null || findImportTemplate(templates, header) !== null;
  const accountOptions = useMemo(
    () => accounts.map((account) => ({ value: account.id, label: account.name })),
    [accounts],
  );
  const accountOrSkipOptions = useMemo(
    () => [...accountOptions, { value: SKIP_FILE_ACCOUNT, label: t("budget.import.settings.skipAccount") }],
    [accountOptions, t],
  );

  const isMapping = bank === CUSTOM_MAPPING;
  // A mapping without its required columns (date, amount, payee or description) cannot read a row: nothing to submit
  const missingColumns = isMapping && validateImportColumns(mapping?.columns ?? []) !== null;
  // One amount column empty in some rows: the file keeps income apart, so it needs debit and credit (else those rows fail)
  const emptyAmounts = isMapping ? countEmptyAmounts(mapping?.columns ?? [], file.records) : 0;
  const singleAccountSelect = !isMultiAccount && fileAccounts.size === 1 && (
    <div className={styles.field}>
      <TargetSelect
        control={control}
        index={0}
        label={t("budget.import.settings.account")}
        placeholder={t("budget.import.settings.selectPlaceholder")}
        options={accountOptions}
        disabled={accounts.length < 2}
      />
      <p className={styles.hint}>{t("budget.import.settings.mainAccountPreselected")}</p>
    </div>
  );

  return (
    <FormProvider {...methods}>
      <form className={styles.form} onSubmit={methods.handleSubmit(onSubmit)} noValidate>
        <div className={styles.fileCard}>
          <FileText aria-hidden="true" className={styles.fileIcon} />
          <span className={styles.fileText}>
            <span className={styles.fileName}>{file.name}</span>
            <span className={styles.fileMeta}>
              {[
                // The file's own size, whatever the current mapping reads of it
                t("budget.import.settings.fileAccountRows", { count: Math.max(file.records.length - 1, 0) }),
                isMultiAccount ? t("budget.import.settings.fileAccountsCount", { count: fileAccounts.size }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={onBack} disabled={isBusy}>
            {t("budget.import.settings.changeFile")}
          </Button>
        </div>

        {/* Half width from `sm`, so these stand apart from the accounts card and the columns table */}
        <div className={styles.twoCols}>
          <div className={styles.field}>
            <div className={styles.bankRow}>
              <FormSelect
                name="bank"
                label={t("budget.import.settings.bank")}
                options={bankOptions}
                containerClassName={styles.bankSelect}
              />
              {/* Column mapping: a quiet hint beside the select, its text in a tooltip */}
              {isMapping && (
                <TooltipProvider delayDuration={300}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className={styles.mappingHint}
                        aria-label={t("budget.import.settings.unrecognizedText")}
                      >
                        <Info aria-hidden="true" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className={styles.mappingHintTooltip}>
                      {t("budget.import.settings.unrecognizedText")}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
            {!isMapping &&
              (isRecognized ? (
                <p className={styles.detected}>
                  <Check aria-hidden="true" />
                  {t("budget.import.settings.bankDetected")}
                </p>
              ) : (
                <p className={styles.hint}>{t("budget.import.settings.bankNotDetected")}</p>
              ))}
          </div>
          {isMapping ? (
            <FormTextField<ImportSettingsFormData>
              name="mapping.name"
              label={t("budget.import.mapping.name")}
              description={t("budget.import.mapping.nameHint")}
              maxLength={TEMPLATE_NAME_MAX_LENGTH}
            />
          ) : (
            singleAccountSelect
          )}
        </div>

        {isMapping && <ImportColumnMapping records={file.records} emptyAmounts={emptyAmounts} />}

        {isMultiAccount && (
          <fieldset className={styles.fileAccounts} aria-labelledby={fileAccountsTitleId}>
            <legend className={styles.fileAccountsHeader}>
              <span id={fileAccountsTitleId} className={styles.fileAccountsTitle}>
                {t("budget.import.settings.fileAccounts")}
              </span>
              <HelpTooltip
                label={t("budget.import.settings.fileAccountsHelp.label")}
                text={t("budget.import.settings.fileAccountsHelp.text")}
              />
            </legend>
            {/* One bordered card: each bank account, an arrow, and where it goes */}
            <ul className={styles.fileAccountRows}>
              {[...fileAccounts].map(([fileAccount, rowCount], index) => (
                <li key={fileAccount} className={styles.fileAccountRow}>
                  <span className={styles.fileAccountName}>
                    <span className={styles.fileAccountMask}>{accountLabel(fileAccount)}</span>
                    <span className={styles.hint}>{t("budget.import.settings.fileAccountRows", { count: rowCount })}</span>
                  </span>
                  <ArrowRight aria-hidden="true" className={styles.fileAccountArrow} />
                  <TargetSelect
                    control={control}
                    index={index}
                    ariaLabel={accountLabel(fileAccount)}
                    placeholder={t("budget.import.settings.selectPlaceholder")}
                    options={accountOrSkipOptions}
                    className={styles.fileAccountSelect}
                  />
                </li>
              ))}
            </ul>
          </fieldset>
        )}

        <div className={styles.twoCols}>
          {/* With a column mapping the account moves down here, beside the currency */}
          {isMapping && singleAccountSelect}
          <FormSelect
            name="fallbackCurrency"
            label={t("budget.import.settings.fallbackCurrency")}
            description={
              isMapping && !mapping?.columns.includes("currency")
                ? t("budget.import.settings.noCurrencyColumn")
                : undefined
            }
            options={currencyOptions}
            isSearchable
          />
        </div>

        <p className={styles.info}>
          <Info aria-hidden="true" />
          {t("budget.import.settings.categoriesInfo")}
        </p>

        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}

        <div className={styles.footer}>
          <Button type="button" variant="outline" onClick={onBack} disabled={isBusy}>
            <ChevronLeft aria-hidden="true" />
            {t("budget.import.back")}
          </Button>
          <Button type="submit" variant="brand" isBusy={isBusy} disabled={missingColumns || emptyAmounts > 0}>
            {source?.kind === "template" && source.isNew
              ? t("budget.import.settings.saveAndPreview")
              : t("budget.import.settings.nextCount", { count: readCount })}
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </form>
    </FormProvider>
  );
};

type TargetSelectProps = {
  control: Control<ImportSettingsFormData>;
  index: number;
  /** A visible label, or `ariaLabel` where the row already names the account. */
  label?: string;
  ariaLabel?: string;
  placeholder: string;
  options: SelectOption[];
  disabled?: boolean;
  className?: string;
};

/** Where one bank account of the file goes. Not `FormSelect disabled`: react-hook-form would drop a disabled field's value on submit. */
const TargetSelect = ({ control, index, label, ariaLabel, placeholder, options, disabled, className }: TargetSelectProps) => {
  const { field, fieldState } = useController({ control, name: `fileAccounts.${index}.target` });

  return (
    <Select
      label={label}
      aria-label={ariaLabel}
      placeholder={placeholder}
      containerClassName={className}
      name={field.name}
      options={options}
      value={options.find((option) => option.value === field.value) ?? null}
      onChange={(option) => option && field.onChange(option.value)}
      onBlur={field.onBlur}
      error={fieldState.error?.message}
      disabled={disabled}
    />
  );
};
