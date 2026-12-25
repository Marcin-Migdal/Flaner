import React, { useMemo } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@flaner/ui-components";
import type { FilamentSpool, RecordUsageResult } from "../../../../api/spools";
import { resolveColorHex } from "../../../../utils/filamentCatalog";
import { getQuickUsageSchema, type QuickUsageFormData } from "../../../../utils/schemas";
import { applyPrint } from "../../../../utils/spoolLifecycle";
import { formatGrams } from "../../../../utils/weight";
import {
  useRecordSpoolUsageMutation,
  useGetStartupWasteQuery,
  useToolsTranslations,
} from "../../../../hooks";
import { GramsField } from "../../../GramsField";
import { SpoolSummary } from "../../SpoolSummary";
import { quickUsageModalStyles as styles } from "./QuickUsageModal.styles";

type QuickUsageModalProps = {
  isOpen: boolean;
  onClose: () => void;
  /** Missing on Start until the user chooses one; nothing can be saved before that. */
  spool?: FilamentSpool;
  /** The print emptied the spool: the result read in the transaction (spool after the print, carryover). */
  onRunOut?: (result: RecordUsageResult) => void;
  /** Above the form: Start's choice of the spool. */
  children?: React.ReactNode;
};

export const QuickUsageModal: React.FC<QuickUsageModalProps> = ({
  isOpen,
  onClose,
  spool,
  onRunOut,
  children,
}) => {
  const { t, i18n } = useToolsTranslations();
  const { data: startupWaste = 1.5 } = useGetStartupWasteQuery();

  const recordUsageMutation = useRecordSpoolUsageMutation({
    onSuccess: (result) => {
      if (result.spool.isFinished) onRunOut?.(result);
    },
  });

  const schema = useMemo(() => getQuickUsageSchema(t), [t]);

  const methods = useForm<QuickUsageFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      modelWeight: undefined,
    },
  });
  const {
    handleSubmit,
    watch,
    reset,
    formState: { isSubmitting },
  } = methods;

  const totalUsage = (model: number) => model + startupWaste;
  const modelWeight = watch("modelWeight") ?? 0;
  const hasModel = modelWeight > 0;
  const remaining = spool && hasModel ? applyPrint(spool, totalUsage(modelWeight)).state.currentWeight : spool?.currentWeight;
  const grams = (value: number) => formatGrams(value, i18n.language);

  const handleClose = () => {
    // Without values, so that the input is emptied too: Start keeps this mounted between openings
    reset();
    onClose();
  };

  const onFormSubmit = (data: QuickUsageFormData) => {
    if (!spool) return;
    recordUsageMutation.mutate({ spoolId: spool.id, usage: totalUsage(data.modelWeight) });
    handleClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("spooler.spools.recordPrint")}</DialogTitle>
        </DialogHeader>

        <FormProvider {...methods}>
          <form onSubmit={handleSubmit(onFormSubmit)} className={styles.form}>
            {children}
            {spool && (
              // The drawing already shows the spool after the print
              <SpoolSummary
                name={spool.name}
                description={t("spooler.spools.remainingLabel", { weight: grams(spool.currentWeight) })}
                colorHex={resolveColorHex(spool)}
                currentWeight={remaining ?? spool.currentWeight}
                initialWeight={spool.initialWeight}
              />
            )}

            <GramsField
              name="modelWeight"
              label={t("spooler.spools.modelWeight")}
              placeholder={t("spooler.spools.modelWeightPlaceholder")}
            />

            <dl className={styles.calculation}>
              <div className={styles.row}>
                <dt>{t("spooler.spools.model")}</dt>
                <dd>{hasModel ? grams(modelWeight) : "–"}</dd>
              </div>
              <div className={styles.row}>
                <dt>{t("spooler.spools.startupWaste")}</dt>
                <dd>{grams(startupWaste)}</dd>
              </div>
              <div className={styles.total}>
                <dt>{t("spooler.spools.remainingAfter")}</dt>
                <dd>{hasModel && remaining !== undefined ? grams(remaining) : "–"}</dd>
              </div>
            </dl>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={handleClose}>
                {t("spooler.common.cancel")}
              </Button>
              <Button type="submit" disabled={!spool || isSubmitting || recordUsageMutation.isPending}>
                {recordUsageMutation.isPending ? t("spooler.common.saving") : t("spooler.spools.recordPrint")}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
};

export default QuickUsageModal;
