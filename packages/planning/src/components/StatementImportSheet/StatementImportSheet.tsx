import { Sheet, SidePanel, Stepper } from "@flaner/ui-components";
import { useCallback, useMemo, useState } from "react";
import type {
  BudgetAccount,
  BudgetCategoryTree,
  BudgetCategoryType,
  BudgetImportRecurringInput,
  BudgetMonth,
  BudgetProfile,
  BudgetSplitOff,
  BudgetTransaction,
  BudgetTransactionInput,
  BudgetTransactionPatch,
  RepeatPattern,
} from "../../api/budget";
import { useGetBudgetRecurringQuery, useGetBudgetRulesQuery } from "../../hooks/api/query";
import {
  useImportBudgetTransactionsMutation,
  useRememberFileAccountMappingsMutation,
  useSaveImportTemplateMutation,
} from "../../hooks/api/mutation";
import { useBudgetWriteErrorToast } from "../../hooks/useBudgetWriteErrorToast";
import { useImportPreview } from "../../hooks/useImportPreview";
import { useIsOnline } from "../../hooks/useIsOnline";
import { useRecurringSuggestions } from "../../hooks/useRecurringSuggestions";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { cachedGuessCategory, guessCategory } from "../../utils/categorizationRules";
import { hasUnconfirmedCategory } from "../../utils/transactionEdits";
import { monthOfDate } from "../../utils/monthLedger";
import type { RecurringSuggestion } from "../../utils/recurringSuggestions";
import { expectedAmount, recurringForMissingAmount } from "../../utils/recurringTransactions";
import { CUSTOM_MAPPING, SKIP_FILE_ACCOUNT, type ImportSettingsFormData } from "../../utils/schemas";
import {
  findImportTemplate,
  importTemplateKey,
  type FileAccountTargets,
  type ImportPreview,
  type ImportPreviewRow,
} from "../../utils/statementImport";
import {
  ImportCategoryDialog,
  ImportFileStep,
  ImportPreviewStep,
  ImportResultStep,
  ImportSettingsStep,
} from "./components";
import {
  blankMapping,
  mappingOf,
  NEW_TEMPLATE_FILE_ACCOUNT,
  readImportRows,
  resolveImportSource,
  type ImportSource,
} from "./importSource";
import { statementImportSheetStyles as styles } from "./StatementImportSheet.styles";
import type { ImportFile, ImportResult } from "./types";
import { sortBudgetAccounts } from "../../utils/sortBudgetAccounts";
import { withoutSplitOff, withSplitOff, withSplitOffPatch } from "../../utils/splitOffs";
import type { TransactionSplitActions } from "../BudgetTransactionList";
import { SplitOffDialog } from "../SplitOffDialog";

const STEPS = ["file", "settings", "preview", "result"] as const;
type ImportStep = (typeof STEPS)[number];

const BUDGET_ERROR = /^planning:errors\.budget\./;

export type StatementImportSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: BudgetProfile;
  accounts: BudgetAccount[];
  categories: BudgetCategoryTree;
  /** Result step: open this month in Transactions. */
  onOpenMonth: (month: BudgetMonth) => void;
};

/**
 * A preview row's stored form: the import gives it its own id. A category picked in the preview is confirmed (and
 * teaches its rule); a rule's guess left untouched stays unconfirmed.
 */
const toInput = ({ transaction: { id: _previewId, ...input } }: ImportPreviewRow): BudgetTransactionInput => ({
  ...input,
  confirmed: input.confirmed && input.categoryId !== null,
});

/** A category set in the preview: confirmed when it changes the row's category, else the row stays as it was. */
const withCategory = (transaction: BudgetTransaction, categoryId: string | null): BudgetTransaction =>
  categoryId === transaction.categoryId ? transaction : { ...transaction, categoryId, confirmed: true };

/** Statement import wizard in a side sheet: File → Settings → Preview → Result. */
export const StatementImportSheet = ({ open, onOpenChange, ...props }: StatementImportSheetProps) => {
  const { t } = usePlanningTranslations();
  // After the File step the header names the file and its bank ("mbank_2026-11.csv · mBank")
  const [fileLabel, setFileLabel] = useState<string | null>(null);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setFileLabel(null);
        onOpenChange(next);
      }}
    >
      <SidePanel
        title={t("budget.import.title")}
        description={fileLabel}
        // Only without a description: Radix warns about a missing one unless told so
        {...(fileLabel ? {} : { "aria-describedby": undefined })}
        className={styles.panel}
        // Escape or a stray click would throw the whole import away: only × and Close leave it
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        {/* Mounted only while open, so every import starts from the File step */}
        <StatementImportWizard
          {...props}
          onFileRead={(read) =>
            setFileLabel(
              t("budget.import.subtitle", {
                file: read.name,
                bank: read.bank ? t(`budget.import.banks.${read.bank}`) : t("budget.import.settings.customMapping"),
              }),
            )
          }
          onClose={() => {
            setFileLabel(null);
            onOpenChange(false);
          }}
        />
      </SidePanel>
    </Sheet>
  );
};

type StatementImportWizardProps = Omit<StatementImportSheetProps, "open" | "onOpenChange"> & {
  onClose: () => void;
  /** A file was read in the File step (the sheet's header names it). */
  onFileRead: (file: ImportFile) => void;
};

const StatementImportWizard = ({
  profile,
  accounts,
  categories,
  onOpenMonth,
  onClose,
  onFileRead,
}: StatementImportWizardProps) => {
  const { t, i18n } = usePlanningTranslations();
  const isOnline = useIsOnline();
  const showWriteError = useBudgetWriteErrorToast();
  const preview = useImportPreview();
  const { mutateAsync: importTransactions, isPending: isImporting } = useImportBudgetTransactionsMutation();
  const rules = useGetBudgetRulesQuery();
  const recurringList = useGetBudgetRecurringQuery();
  const { mutate: rememberMappings } = useRememberFileAccountMappingsMutation();
  const saveTemplate = useSaveImportTemplateMutation();

  const [step, setStep] = useState<ImportStep>("file");
  const [file, setFile] = useState<ImportFile | null>(null);
  const [settings, setSettings] = useState<ImportSettingsFormData | null>(null);
  const [targets, setTargets] = useState<FileAccountTargets>({});
  const [rows, setRows] = useState<ImportPreviewRow[]>([]);
  const [errors, setErrors] = useState<ImportPreview["errors"]>([]);
  const [skipped, setSkipped] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [recurringOn, setRecurringOn] = useState<Set<string>>(new Set());
  // The row (and its part, when editing one) the split-off dialog is open for
  const [splitOffTarget, setSplitOffTarget] = useState<{
    transaction: BudgetTransaction;
    splitOff: BudgetSplitOff | null;
  } | null>(null);

  // Recurring?: suggestions over the last 12 months plus the file rows that will be imported (an unchecked row drops
  // out, so the toggle moves to the group's newest checked row); loaded once the file is read, so ready by the Preview
  const importedRows = useMemo(
    () => rows.filter((row) => row.status === "new" && selected.has(row.transaction.id)),
    [rows, selected],
  );
  const { suggestions } = useRecurringSuggestions({ accounts, fileRows: importedRows, enabled: step !== "file" });
  // Row id → the suggestion whose newest file row it is (the row carrying the toggle)
  const suggestionsByRow = useMemo(() => {
    const rowIds = new Map(importedRows.map((row) => [row.rowNumber, row.transaction.id]));
    return new Map(
      (suggestions ?? []).flatMap((suggestion): [string, RecurringSuggestion][] => {
        const rowId = suggestion.newestFileRowNumber === null ? undefined : rowIds.get(suggestion.newestFileRowNumber);
        return rowId ? [[rowId, suggestion]] : [];
      }),
    );
  }, [suggestions, importedRows]);
  const recurringPatterns = useMemo(
    () => new Map([...suggestionsByRow].map(([rowId, { pattern }]): [string, RepeatPattern] => [rowId, pattern])),
    [suggestionsByRow],
  );

  // Asked for every row on every render: worked out once per row
  const suggestCategory = useMemo(() => cachedGuessCategory(rules.data ?? [], categories), [rules.data, categories]);

  const mainAccount = accounts.find((account) => account.id === profile.mainAccountId) ?? accounts[0];

  const { fileAccountMappings } = profile;
  const templates = profile.importTemplates ?? [];
  // A remembered mapping wins while its account still exists; a one-account file falls back to the main account
  const defaultTarget = useCallback(
    (fileAccount: string, isOnlyAccount: boolean) => {
      const remembered = fileAccountMappings[fileAccount];
      if (remembered === null && !isOnlyAccount) return SKIP_FILE_ACCOUNT;
      if (remembered && accounts.some((account) => account.id === remembered)) return remembered;
      return isOnlyAccount ? (mainAccount?.id ?? "") : "";
    },
    [fileAccountMappings, accounts, mainAccount],
  );

  // A template-read file's rows without an account number are remembered per template (a new mapping's placeholder
  // becomes its name); the rest per account number
  const targetsOf = (values: ImportSettingsFormData, source: ImportSource): FileAccountTargets =>
    Object.fromEntries(
      values.fileAccounts.map(({ fileAccount, target }) => [
        source.kind === "template" && fileAccount === NEW_TEMPLATE_FILE_ACCOUNT ? importTemplateKey(source.template.name) : fileAccount,
        target === SKIP_FILE_ACCOUNT ? null : target,
      ]),
    );

  const buildPreview = async (values: ImportSettingsFormData) => {
    if (!file) return;
    const source = resolveImportSource(values, file.records[0] ?? [], templates);
    if (!source) return;
    setSettings(values);
    saveTemplate.reset();
    // A new mapping is saved first, so the next file of its kind is recognized even if this import is abandoned
    if (source.kind === "template" && source.isNew) await saveTemplate.mutateAsync(source.template);
    const fileTargets = targetsOf(values, source);
    setTargets(fileTargets);
    const built = await preview.mutateAsync({
      rows: readImportRows(source, file.records),
      targets: fileTargets,
      fallbackCurrency: values.fallbackCurrency || profile.mainCurrency,
      mainCurrency: profile.mainCurrency,
      fileName: file.name,
    });
    // Rules guess categories for the new rows; a guess stays unconfirmed until the user changes it. A row without an
    // amount that belongs to a recurring transaction takes its expected amount
    const guessed = built.rows.map((row): ImportPreviewRow => {
      const transaction = { ...row.transaction, categoryId: guessCategory(rules.data ?? [], categories, row.transaction) };
      const recurring = row.amountMissing ? recurringForMissingAmount(recurringList.data ?? [], transaction) : null;
      if (!recurring) return { ...row, transaction };
      const { amount } = expectedAmount(recurring);
      return {
        ...row,
        amountFromRecurring: true,
        transaction: { ...transaction, amount, amountMain: Math.round(amount * transaction.rate) },
      };
    });
    setRows(guessed);
    setErrors(built.errors);
    setSkipped(built.skipped);
    // A row still without an amount stays unchecked until one is typed in
    setSelected(
      new Set(guessed.filter((row) => row.status === "new" && row.transaction.amount > 0).map((row) => row.transaction.id)),
    );
    setRecurringOn(new Set());
    setStep("preview");
  };

  const updateRows = (update: (transaction: BudgetTransaction) => BudgetTransaction | null) =>
    setRows((current) =>
      current.map((row) => {
        const next = update(row.transaction);
        return next ? { ...row, transaction: next } : row;
      }),
    );

  // An in-place edit of a preview row (category, payee, title, amount), as in the Transactions list
  const updateRow = (id: string, patch: BudgetTransactionPatch) => {
    updateRows((transaction) => (transaction.id === id ? { ...transaction, ...patch } : null));
    // A typed-in missing amount checks its row
    if (patch.amount && rows.some((row) => row.transaction.id === id && row.amountMissing)) {
      setSelected((current) => new Set(current).add(id));
    }
  };

  // A split-off is kept on its row and stored with it on Import; the dialog checks it fits, as Split off does
  const splitActions: TransactionSplitActions = {
    onSplitOff: (transaction) => setSplitOffTarget({ transaction, splitOff: null }),
    onEditSplitOff: (transaction, splitOff) => setSplitOffTarget({ transaction, splitOff }),
    onRemoveSplitOff: ({ id }, splitOff) =>
      updateRows((transaction) => (transaction.id === id ? withoutSplitOff(transaction, splitOff.id) : null)),
  };

  // A row without an amount is never imported at 0
  const isChecked = (row: ImportPreviewRow) =>
    row.status !== "pending" && row.transaction.amount > 0 && selected.has(row.transaction.id);
  const checkedTypes = [...new Set(rows.filter(isChecked).map((row) => row.transaction.type))];

  const setCategory = (categoryIds: Partial<Record<BudgetCategoryType, string>>) =>
    updateRows((transaction) => {
      const categoryId = categoryIds[transaction.type];
      return selected.has(transaction.id) && categoryId ? withCategory(transaction, categoryId) : null;
    });

  /**
   * Toggled rows that are imported: each suggestion's group is its stored history plus its file rows checked for
   * import (an unchecked toggled row creates nothing).
   */
  const recurringToCreate = (toImport: ImportPreviewRow[]): BudgetImportRecurringInput[] => {
    const inputIndexes = new Map(toImport.map((row, index) => [row.transaction.id, index]));
    const fileRowIds = new Set(rows.map((row) => row.transaction.id));
    return [...suggestionsByRow]
      .filter(([rowId]) => recurringOn.has(rowId) && inputIndexes.has(rowId))
      .map(([, { pattern, transactions }]) => ({
        rule: { pattern, end: { type: "never" } },
        history: transactions.map(({ transaction }) => transaction).filter(({ id }) => !fileRowIds.has(id)),
        inputIndexes: transactions.flatMap(({ transaction }) => inputIndexes.get(transaction.id) ?? []),
      }));
  };

  const runImport = async () => {
    const toImport = rows.filter(isChecked);
    const recurringInputs = recurringToCreate(toImport);
    try {
      const added = await importTransactions({ inputs: toImport.map(toInput), recurring: recurringInputs });
      const newest = added.reduce<string | null>((max, { date }) => (max && max > date ? max : date), null);
      // Best effort: the transactions are in; a mapping that fails to save is just asked again next time
      rememberMappings(targets);
      const targetIds = [...new Set(Object.values(targets).filter((target) => target !== null))];
      setResult({
        imported: targetIds.map((accountId) => ({
          accountName: accounts.find((account) => account.id === accountId)?.name ?? "",
          count: added.filter((transaction) => transaction.accountId === accountId).length,
        })),
        recurring: recurringInputs.length,
        skipped,
        duplicates: rows.filter((row) => row.status === "duplicate" && !isChecked(row)).length,
        pending: rows.filter((row) => row.status === "pending").map((row) => row.transaction.payee),
        errors,
        unconfirmed: added.filter(hasUnconfirmedCategory).length,
        newestMonth: newest ? monthOfDate(newest) : null,
      });
      setStep("result");
    } catch (error) {
      if (error instanceof Error) {
        showWriteError(error, { retry: () => void runImport(), fallbackKey: "toasts.budget.importError" });
      }
    }
  };

  const previewError = saveTemplate.error
    ? t("budget.import.settings.templateSaveError")
    : preview.error
      ? BUDGET_ERROR.test(preview.error.message)
        ? t(preview.error.message)
        : t("budget.import.settings.previewError")
      : null;

  // A file recognized by a saved template opens with it; any other unrecognized file opens on column mapping
  const defaultSettings = (read: ImportFile): Partial<ImportSettingsFormData> => {
    const template = findImportTemplate(templates, read.records[0] ?? []);
    return {
      bank: read.bank ?? (template ? importTemplateKey(template.name) : CUSTOM_MAPPING),
      mapping: template ? mappingOf(template) : blankMapping(read.records[0] ?? []),
      fileAccounts: [],
      fallbackCurrency: mainAccount?.defaultCurrency ?? profile.mainCurrency,
    };
  };

  return (
    <>
      <Stepper
        className={styles.stepper}
        steps={STEPS.map((id) => ({ id, label: t(`budget.import.steps.${id}`) }))}
        currentStep={step === "result" ? STEPS.length : STEPS.indexOf(step)}
      />

      {step === "file" && (
        <ImportFileStep
          templates={templates}
          onRead={(read) => {
            setFile(read);
            onFileRead(read);
            setSettings(null);
            preview.reset();
            saveTemplate.reset();
            setStep("settings");
          }}
        />
      )}

      {step === "settings" && file && (
        <ImportSettingsStep
          file={file}
          accounts={sortBudgetAccounts(accounts, profile.mainAccountId, i18n.language)}
          templates={templates}
          defaultValues={settings ?? defaultSettings(file)}
          defaultTarget={defaultTarget}
          isBusy={preview.isPending || saveTemplate.isPending}
          error={previewError}
          onBack={() => setStep("file")}
          onSubmit={(values) => void buildPreview(values).catch(() => undefined)}
        />
      )}

      {step === "preview" && (
        <ImportPreviewStep
          rows={rows}
          errors={errors}
          selected={selected}
          categories={categories}
          accounts={accounts}
          mainCurrency={profile.mainCurrency}
          onToggle={(id, checked) => {
            setSelected((current) => {
              const next = new Set(current);
              if (checked) next.add(id);
              else next.delete(id);
              return next;
            });
            // An unchecked row loses its Recurring? choice, so checking it again shows the toggle off
            if (!checked)
              setRecurringOn((current) => {
                const next = new Set(current);
                next.delete(id);
                return next;
              });
          }}
          recurringPatterns={recurringPatterns}
          recurringOn={recurringOn}
          onToggleRecurring={(id, on) =>
            setRecurringOn((current) => {
              const next = new Set(current);
              if (on) next.add(id);
              else next.delete(id);
              return next;
            })
          }
          onUpdate={updateRow}
          splitActions={splitActions}
          suggestCategory={suggestCategory}
          onSetCategory={() => setIsCategoryOpen(true)}
          onConfirmCategories={() =>
            updateRows((transaction) =>
              selected.has(transaction.id) && transaction.categoryId && !transaction.confirmed
                ? { ...transaction, confirmed: true }
                : null,
            )
          }
          onBack={() => setStep("settings")}
          onImport={() => void runImport()}
          isImporting={isImporting}
          importDisabled={!isOnline}
        />
      )}

      {step === "result" && result && (
        <ImportResultStep result={result} onOpenMonth={onOpenMonth} onClose={onClose} />
      )}

      {splitOffTarget && (
        <SplitOffDialog
          open
          onOpenChange={(next) => !next && setSplitOffTarget(null)}
          transaction={splitOffTarget.transaction}
          splitOff={splitOffTarget.splitOff}
          categories={categories}
          onSave={(input) => {
            const { transaction: target, splitOff } = splitOffTarget;
            updateRows((transaction) =>
              transaction.id !== target.id
                ? null
                : splitOff
                  ? withSplitOffPatch(transaction, splitOff.id, input)
                  : withSplitOff(transaction, input),
            );
          }}
        />
      )}

      <ImportCategoryDialog
        open={isCategoryOpen}
        onOpenChange={setIsCategoryOpen}
        types={checkedTypes}
        categories={categories}
        onApply={setCategory}
      />
    </>
  );
};
