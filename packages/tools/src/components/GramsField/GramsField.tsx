import React, { useId } from "react";
import { useFormContext } from "react-hook-form";
import { Field, FieldError, FieldLabel, Input } from "@flaner/ui-components";
import { gramsFieldStyles as styles } from "./GramsField.styles";
import { useToolsTranslations } from "../../hooks";

type GramsFieldProps = {
  name: string;
  label: string;
  placeholder?: string;
};

const toGrams = (value: string | number | null | undefined) =>
  value === "" || value === null || value === undefined ? null : Number(value);

/** A form's weight field with a "g" inside. `TextField` has no slot for a unit: its number field shows step arrows there. */
export const GramsField: React.FC<GramsFieldProps> = ({ name, label, placeholder }) => {
  const { t } = useToolsTranslations();
  const { register, getFieldState, formState } = useFormContext();
  const id = useId();
  const { error } = getFieldState(name, formState);

  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className={styles.control}>
        <Input
          id={id}
          type="number"
          step="any"
          inputMode="decimal"
          placeholder={placeholder}
          aria-invalid={!!error}
          className={styles.input}
          {...register(name, { setValueAs: toGrams })}
        />
        <span aria-hidden="true" className={styles.unit}>
          {t("spooler.common.grams")}
        </span>
      </div>
      {error && <FieldError>{error.message}</FieldError>}
    </Field>
  );
};

export default GramsField;
