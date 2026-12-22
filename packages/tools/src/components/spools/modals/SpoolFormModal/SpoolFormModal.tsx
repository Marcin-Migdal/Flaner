import React, { useEffect, useMemo, useRef } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormSelect,
  FormTextField,
} from "@flaner/ui-components";
import type { FilamentSpool, SpoolInput } from "../../../../api/spools";
import type { FilamentTemplate } from "../../../../api/templates";
import { getSpoolSchema, type SpoolFormData } from "../../../../utils/schemas";
import { resolveColorHex } from "../../../../utils/filamentCatalog";
import { filamentLabel } from "../../../../utils/filamentNames";
import { formatGrams } from "../../../../utils/weight";
import { GramsField } from "../../../GramsField";
import { SpoolSummary } from "../../SpoolSummary";
import {
  useAddSpoolMutation,
  useEditSpoolMutation,
  useToolsTranslations,
} from "../../../../hooks";

/** What the form is open for. */
export type SpoolFormTarget =
  /** A new spool, from this template when the user came from its row. */
  | { mode: "add"; template?: FilamentTemplate }
  | { mode: "edit"; spool: FilamentSpool }
  /** A spool that replaces a finished one (`nextSpoolPrefill`): its values come in ready, carryover included. */
  | { mode: "clone"; prefill: SpoolInput };

type SpoolFormModalProps = {
  /** `null`: closed. */
  target: SpoolFormTarget | null;
  onClose: () => void;
  /** A new spool was saved (not an edit). */
  onAdded?: () => void;
  templates: FilamentTemplate[];
};

/** The values a template suggests for a new spool. */
const templateValues = (template: FilamentTemplate): SpoolFormData => ({
  templateId: template.id,
  name: `${template.material} ${template.type} ${template.colorName}`,
  initialWeight: template.defaultWeight,
  currentWeight: template.defaultWeight,
});

export const SpoolFormModal: React.FC<SpoolFormModalProps> = ({
  target,
  onClose,
  onAdded,
  templates,
}) => {
  const { t, i18n } = useToolsTranslations();
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const isOpen = !!target;
  const isCloneMode = target?.mode === "clone";
  const initialData = target?.mode === "edit" ? target.spool : null;

  const defaultValues: SpoolFormData = useMemo(
    () => ({
      templateId: "",
      name: "",
      initialWeight: 975,
      currentWeight: 975,
    }),
    [],
  );

  const schema = useMemo(() => getSpoolSchema(t), [t]);

  const methods = useForm<SpoolFormData>({
    resolver: zodResolver(schema),
    defaultValues,
  });

  const { watch, setValue, reset, handleSubmit, formState } = methods;
  const watchTemplateId = watch("templateId");
  const prevTemplateIdRef = useRef<string>("");

  const handleClose = () => {
    reset(defaultValues);
    prevTemplateIdRef.current = "";
    prevInitialWeightRef.current = defaultValues.initialWeight;
    onClose();
  };

  const addSpoolMutation = useAddSpoolMutation({
    onSuccess: () => {
      onAdded?.();
      handleClose();
    },
  });

  const editSpoolMutation = useEditSpoolMutation({
    onSuccess: () => {
      handleClose();
    },
  });

  // Trigger auto-focus in clone mode
  useEffect(() => {
    if (isOpen && isCloneMode && submitButtonRef.current) {
      const timer = setTimeout(() => {
        submitButtonRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isOpen, isCloneMode]);

  const watchInitialWeight = watch("initialWeight");
  const prevInitialWeightRef = useRef(watchInitialWeight);

  // Sync currentWeight when initialWeight changes for new spools
  useEffect(() => {
    if (!initialData && !isCloneMode && isOpen) {
      if (prevInitialWeightRef.current !== watchInitialWeight) {
        prevInitialWeightRef.current = watchInitialWeight;
        setValue("currentWeight", watchInitialWeight);
      }
    }
  }, [watchInitialWeight, initialData, isCloneMode, isOpen, setValue]);

  // Load the target's values, and reset cleanly on open/close
  useEffect(() => {
    let values = defaultValues;
    if (target?.mode === "clone") values = target.prefill;
    else if (target?.mode === "edit") {
      const { templateId, name, initialWeight, currentWeight } = target.spool;
      values = { templateId: templateId ?? "", name, initialWeight, currentWeight };
    } else if (target?.template) values = templateValues(target.template);

    reset(values);
    prevTemplateIdRef.current = values.templateId;
    prevInitialWeightRef.current = values.initialWeight;
  }, [target, reset, defaultValues]);

  // Auto-fill template values ONLY when choosing or changing template on new spool
  useEffect(() => {
    if (isOpen && !initialData && !isCloneMode && watchTemplateId && watchTemplateId !== prevTemplateIdRef.current) {
      prevTemplateIdRef.current = watchTemplateId;
      const selected = templates.find((tmpl) => tmpl.id === watchTemplateId);
      if (selected) {
        const values = templateValues(selected);
        setValue("name", values.name);
        setValue("initialWeight", values.initialWeight);
        setValue("currentWeight", values.currentWeight);
        prevInitialWeightRef.current = selected.defaultWeight;
      }
    }
  }, [watchTemplateId, setValue, templates, initialData, isCloneMode, isOpen]);

  const onFormSubmit = (data: SpoolFormData) => {
    const selectedTemplate = templates.find((tmpl) => tmpl.id === data.templateId);
    const inputPayload: SpoolInput = {
      templateId: data.templateId,
      name: data.name,
      initialWeight: data.initialWeight,
      currentWeight: data.currentWeight,
    };

    if (initialData) {
      editSpoolMutation.mutate({
        spoolId: initialData.id,
        data: inputPayload,
        selectedTemplate,
      });
    } else {
      addSpoolMutation.mutate({
        data: inputPayload,
        selectedTemplate,
      });
    }
  };

  const templateOptions = useMemo(
    () =>
      templates.map((tmpl) => ({
        value: tmpl.id,
        label: filamentLabel(t, tmpl),
      })),
    [templates, t],
  );

  // The drawing follows the form; a spool whose template is gone keeps its own colour
  const filament = templates.find((tmpl) => tmpl.id === watchTemplateId) ?? initialData;
  const watchName = watch("name");
  const total = watchInitialWeight ?? 0;
  const left = watch("currentWeight") ?? 0;
  const describeSpool = () => {
    if (!filament && !isCloneMode) return t("spooler.spools.pickTemplateHint");
    if (left > 0 && left === total) return t("spooler.spools.fullSpool");
    return t("spooler.spools.remainingOf", {
      weight: formatGrams(left, i18n.language),
      total: formatGrams(total, i18n.language),
    });
  };

  const isPending = addSpoolMutation.isPending || editSpoolMutation.isPending;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {initialData ? t("spooler.spools.editSpool") : t("spooler.spools.addSpool")}
          </DialogTitle>
        </DialogHeader>

        <FormProvider {...methods}>
          <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-4">
            <SpoolSummary
              name={watchName || t("spooler.spools.unnamedSpool")}
              description={describeSpool()}
              colorHex={filament ? resolveColorHex(filament) : undefined}
              currentWeight={left}
              initialWeight={total}
            />

            <FormSelect
              name="templateId"
              label={t("spooler.spools.template")}
              placeholder={t("spooler.spools.selectTemplate")}
              options={templateOptions}
            />

            <FormTextField
              name="name"
              label={t("spooler.spools.spoolName")}
              placeholder={t("spooler.spools.spoolNamePlaceholder")}
              description={initialData || isCloneMode ? undefined : t("spooler.spools.spoolNameHint")}
            />

            <div className="grid grid-cols-2 gap-3">
              <GramsField name="initialWeight" label={t("spooler.spools.initialWeight")} />

              <GramsField name="currentWeight" label={t("spooler.spools.currentWeight")} />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={handleClose} disabled={isPending}>
                {t("spooler.common.cancel")}
              </Button>
              <Button
                ref={submitButtonRef}
                type="submit"
                disabled={isPending || formState.isSubmitting}
              >
                {isPending
                  ? t("spooler.common.saving")
                  : initialData
                  ? t("spooler.spools.editSpool")
                  : t("spooler.spools.addSpool")}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
};

export default SpoolFormModal;
