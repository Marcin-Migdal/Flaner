import type { FieldPath, FieldValues } from "react-hook-form";
import { useFormField, type FormFieldProps } from "../../hooks/useFormField";
import { KeywordListField, type KeywordListFieldProps } from "../KeywordListField";

export type FormKeywordListFieldProps<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> = FormFieldProps<KeywordListFieldProps, TFieldValues, TName>;

export function FormKeywordListField<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>(props: FormKeywordListFieldProps<TFieldValues, TName>) {
  const { field, error, rest } = useFormField(props);

  return <KeywordListField {...rest} {...field} error={error} />;
}
